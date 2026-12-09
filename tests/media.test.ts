import { describe, it, expect } from "vitest";
import {
  MAX_FILE_BYTES,
  MAX_MEDIA_PER_POST,
  blobStorageEnabled,
  validateUploadFile,
  validateUploadBatch,
  combineMediaUrls,
  countMedia,
} from "@/lib/media";

const foto = { name: "foto.jpg", size: 2 * 1024 * 1024, type: "image/jpeg" };
const video = { name: "video.mp4", size: 40 * 1024 * 1024, type: "video/mp4" };

describe("mídias da galeria (Vercel Blob)", () => {
  it("aceita foto e vídeo dentro do limite de 60 MB", () => {
    expect(validateUploadFile(foto)).toBeNull();
    expect(validateUploadFile(video)).toBeNull();
    expect(validateUploadFile({ ...foto, size: MAX_FILE_BYTES })).toBeNull();
  });

  it("recusa arquivo maior que 60 MB, com aviso em pt-BR", () => {
    const err = validateUploadFile({ name: "grande.mp4", size: MAX_FILE_BYTES + 1, type: "video/mp4" });
    expect(err).toContain("grande.mp4");
    expect(err).toContain("60 MB");
  });

  it("recusa arquivo que não é foto nem vídeo", () => {
    const err = validateUploadFile({ name: "doc.pdf", size: 1000, type: "application/pdf" });
    expect(err).toContain("não é foto nem vídeo");
  });

  it("soma uploads + URLs no limite de 10 mídias por post", () => {
    // 8 já no post + 3 novos = 11 → recusa
    const err = validateUploadBatch([foto, foto, foto], 8);
    expect(err).toContain(String(MAX_MEDIA_PER_POST));
    // 8 já no post + 2 novos = 10 → aceita
    expect(validateUploadBatch([foto, video], 8)).toBeNull();
    // lote vazio nunca erra
    expect(validateUploadBatch([], 10)).toBeNull();
  });

  it("monta a lista mista: uploads primeiro, depois as URLs coladas", () => {
    const urls = combineMediaUrls(
      ["https://loja.public.blob.vercel-storage.com/posts/foto-abc.jpg"],
      "https://exemplo.com/a.jpg\n\n  https://exemplo.com/b.mp4  \n"
    );
    expect(urls).toEqual([
      "https://loja.public.blob.vercel-storage.com/posts/foto-abc.jpg",
      "https://exemplo.com/a.jpg",
      "https://exemplo.com/b.mp4",
    ]);
  });

  it("montagem remove duplicadas, ignora linhas vazias e limita a 10", () => {
    const texto = Array.from({ length: 15 }, (_, i) => `https://exemplo.com/${i}.jpg`).join("\n");
    const urls = combineMediaUrls(["https://exemplo.com/0.jpg"], texto);
    expect(urls).toHaveLength(MAX_MEDIA_PER_POST);
    expect(new Set(urls).size).toBe(urls.length);
    expect(combineMediaUrls([], "")).toEqual([]);
    expect(combineMediaUrls([], "\n  \n")).toEqual([]);
  });

  it("conta mídias somando uploads e linhas de URL", () => {
    expect(countMedia(2, "https://a.com/1.jpg\nhttps://a.com/2.jpg\n")).toBe(4);
    expect(countMedia(0, "")).toBe(0);
    expect(countMedia(3, "\n\n")).toBe(3);
  });

  it("blobStorageEnabled reflete a presença do token (sem expor valor)", () => {
    expect(blobStorageEnabled({})).toBe(false);
    expect(blobStorageEnabled({ BLOB_READ_WRITE_TOKEN: "" })).toBe(false);
    expect(blobStorageEnabled({ BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_exemplo" })).toBe(true);
  });
});
