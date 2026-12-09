import { describe, it, expect } from "vitest";
import {
  ACCEPT_ATTR,
  MAX_FILE_BYTES,
  MAX_MEDIA_PER_POST,
  SERVER_UPLOAD_MAX_BYTES,
  blobReadWriteToken,
  blobStorageEnabled,
  canUseServerFallback,
  contentTypeForFile,
  fileExtension,
  isMediaFile,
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

  it("aceita .webp/.jpg/.png/.mp4 de ponta a ponta, inclusive sem MIME do navegador", () => {
    expect(validateUploadFile({ name: "foto.webp", size: 500_000, type: "image/webp" })).toBeNull();
    expect(validateUploadFile({ name: "foto.jpg", size: 500_000, type: "image/jpeg" })).toBeNull();
    expect(validateUploadFile({ name: "foto.png", size: 500_000, type: "image/png" })).toBeNull();
    expect(validateUploadFile({ name: "clip.mp4", size: 500_000, type: "video/mp4" })).toBeNull();
    // Alguns aparelhos entregam a foto .webp sem tipo (ou genérico):
    // a extensão precisa bastar para aceitar e para deduzir o MIME.
    expect(validateUploadFile({ name: "foto.webp", size: 500_000, type: "" })).toBeNull();
    expect(validateUploadFile({ name: "foto.webp", size: 500_000, type: "application/octet-stream" })).toBeNull();
    expect(isMediaFile("foto.webp", "")).toBe(true);
    expect(isMediaFile("doc.pdf", "application/pdf")).toBe(false);
    expect(contentTypeForFile("foto.webp", "")).toBe("image/webp");
    expect(contentTypeForFile("foto.jpg", "application/octet-stream")).toBe("image/jpeg");
    expect(contentTypeForFile("clip.mp4", "")).toBe("video/mp4");
    expect(contentTypeForFile("foto.png", "image/png")).toBe("image/png");
    expect(fileExtension("ALT_64E6CBA2B661D.WEBP")).toBe("webp");
    expect(fileExtension("sem-extensao")).toBe("");
  });

  it("envio alternativo pelo servidor só vale até 4 MB", () => {
    expect(canUseServerFallback(1)).toBe(true);
    expect(canUseServerFallback(SERVER_UPLOAD_MAX_BYTES)).toBe(true);
    expect(canUseServerFallback(SERVER_UPLOAD_MAX_BYTES + 1)).toBe(false);
    expect(canUseServerFallback(0)).toBe(false);
  });

  it("aceita TODOS os formatos de imagem e vídeo, inclusive sem MIME", () => {
    const imagens = ["jpg", "jpeg", "png", "webp", "gif", "avif", "bmp", "svg"];
    const videos = ["mp4", "m4v", "mov", "webm"];
    for (const ext of [...imagens, ...videos]) {
      expect(validateUploadFile({ name: `arquivo.${ext}`, size: 500_000, type: "" })).toBeNull();
      expect(validateUploadFile({ name: `arquivo.${ext}`, size: 500_000, type: "application/octet-stream" })).toBeNull();
      expect(isMediaFile(`arquivo.${ext}`, "")).toBe(true);
    }
    expect(contentTypeForFile("a.avif", "")).toBe("image/avif");
    expect(contentTypeForFile("a.bmp", "")).toBe("image/bmp");
    expect(contentTypeForFile("a.svg", "")).toBe("image/svg+xml");
    expect(contentTypeForFile("a.gif", "")).toBe("image/gif");
    expect(contentTypeForFile("a.mov", "")).toBe("video/quicktime");
    expect(contentTypeForFile("a.webm", "")).toBe("video/webm");
    // O accept do input anuncia todos os formatos:
    for (const ext of [...imagens, ...videos]) {
      expect(ACCEPT_ATTR).toContain(`.${ext}`);
    }
  });

  it("blobStorageEnabled reflete a presença do token (sem expor valor)", () => {
    expect(blobStorageEnabled({})).toBe(false);
    expect(blobStorageEnabled({ BLOB_READ_WRITE_TOKEN: "" })).toBe(false);
    expect(blobStorageEnabled({ BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_exemplo" })).toBe(true);
    expect(blobStorageEnabled({ PUBLIC_BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_publico" })).toBe(true);
  });

  it("token do Blob: PUBLIC_BLOB_READ_WRITE_TOKEN tem prioridade, com fallback", () => {
    expect(blobReadWriteToken({})).toBeUndefined();
    expect(blobReadWriteToken({ BLOB_READ_WRITE_TOKEN: "antigo" })).toBe("antigo");
    expect(blobReadWriteToken({ PUBLIC_BLOB_READ_WRITE_TOKEN: "novo" })).toBe("novo");
    expect(
      blobReadWriteToken({ PUBLIC_BLOB_READ_WRITE_TOKEN: "novo", BLOB_READ_WRITE_TOKEN: "antigo" })
    ).toBe("novo");
    // PUBLIC vazio cai para o fallback:
    expect(
      blobReadWriteToken({ PUBLIC_BLOB_READ_WRITE_TOKEN: "", BLOB_READ_WRITE_TOKEN: "antigo" })
    ).toBe("antigo");
  });
});
