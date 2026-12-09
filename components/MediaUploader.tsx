"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { upload } from "@vercel/blob/client";
import { api } from "@/components/api";
import {
  combineMediaUrls,
  countMedia,
  validateUploadBatch,
  validateUploadFile,
  MAX_MEDIA_PER_POST,
  MAX_FILE_MB,
} from "@/lib/media";

type Item = {
  id: number;
  file: File;
  name: string;
  kind: "image" | "video";
  preview: string; // objectURL local — aparece na hora
  status: "enviando" | "enviado" | "erro";
  progress: number;
  url?: string;
  error?: string;
};

let nextId = 1;

// Upload de mídias com prévia INSTANTÂNEA (objectURL) antes do envio:
// corrige o bug "seleciono a imagem e ela não aparece".
// value = URLs prontas (uploads concluídos + linhas do campo de URLs).
export default function MediaUploader({
  value,
  onChange,
  max = MAX_MEDIA_PER_POST,
  showUrlField = true,
  onBusyChange,
  onPreviewChange,
}: {
  value: string[];
  onChange: (urls: string[]) => void;
  max?: number;
  showUrlField?: boolean;
  onBusyChange?: (busy: boolean) => void;
  onPreviewChange?: (urls: string[]) => void;
}) {
  const [items, setItems] = useState<Item[]>([]);
  const [urlText, setUrlText] = useState("");
  const [blobOn, setBlobOn] = useState<boolean | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [singleUrl, setSingleUrl] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef<Item[]>([]);
  const urlTextRef = useRef("");
  const singleMode = max <= 1 && !showUrlField;

  useEffect(() => {
    api("/api/media").then((d) => setBlobOn(!!d.blobEnabled)).catch(() => setBlobOn(false));
  }, []);

  const emit = useCallback((nextItems: Item[], nextUrlText: string) => {
    itemsRef.current = nextItems;
    urlTextRef.current = nextUrlText;
    if (singleMode) {
      const done = nextItems.find((i) => i.status === "enviado" && i.url);
      onChange(done?.url ? [done.url] : []);
    } else {
      onChange(combineMediaUrls(nextItems.filter((i) => i.status === "enviado" && i.url).map((i) => i.url!), nextUrlText).slice(0, max));
    }
    if (onPreviewChange) {
      const previews = nextItems.map((i) => (i.status === "enviado" && i.url ? i.url : i.preview));
      const lines = nextUrlText.split("\n").map((s) => s.trim()).filter(Boolean);
      onPreviewChange(singleMode ? previews.slice(0, 1) : [...previews, ...lines]);
    }
    if (onBusyChange) onBusyChange(nextItems.some((i) => i.status === "enviando"));
  }, [max, onBusyChange, onChange, onPreviewChange, singleMode]);

  const patchItem = useCallback((id: number, patch: Partial<Item>) => {
    const next = itemsRef.current.map((i) => (i.id === id ? { ...i, ...patch } : i));
    setItems(next);
    emit(next, urlTextRef.current);
    return next;
  }, [emit]);

  const doUpload = useCallback(async (item: Item) => {
    try {
      const blob = await upload(`posts/${item.file.name}`, item.file, {
        access: "public",
        handleUploadUrl: "/api/media/upload",
        onUploadProgress: (p) => patchItem(item.id, { progress: Math.round(p.percentage) }),
      });
      patchItem(item.id, { status: "enviado", url: blob.url, progress: 100 });
    } catch (e: any) {
      patchItem(item.id, { status: "erro", error: e?.message || "Falha no envio." });
    }
  }, [patchItem]);

  function onPickFiles(list: FileList | File[] | null) {
    if (fileRef.current) fileRef.current.value = "";
    if (!list || !list.length) return;
    const files = Array.from(list);
    setErr(null);
    const already = singleMode ? itemsRef.current.length : countMedia(itemsRef.current.length, urlTextRef.current);
    if (already + files.length > max) {
      setErr(`No máximo ${max} mídia(s) aqui. Você já tem ${already} e tentou adicionar ${files.length}.`);
      return;
    }
    const batchErr = validateUploadBatch(files.map((f) => ({ name: f.name, size: f.size, type: f.type })), already);
    if (batchErr) { setErr(batchErr); return; }
    const novos: Item[] = files.map((f) => ({
      id: nextId++,
      file: f,
      name: f.name,
      kind: f.type.startsWith("video/") ? "video" : "image",
      preview: URL.createObjectURL(f),
      status: "enviando" as const,
      progress: 0,
    }));
    const next = [...itemsRef.current, ...novos];
    setItems(next);
    emit(next, urlTextRef.current);
    novos.forEach((n) => { void doUpload(n); });
  }

  function removeItem(id: number) {
    const it = itemsRef.current.find((i) => i.id === id);
    if (it) URL.revokeObjectURL(it.preview);
    const next = itemsRef.current.filter((i) => i.id !== id);
    setItems(next);
    emit(next, urlTextRef.current);
  }

  function retry(item: Item) {
    const ferr = validateUploadFile({ name: item.file.name, size: item.file.size, type: item.file.type });
    if (ferr) { patchItem(item.id, { status: "erro", error: ferr }); return; }
    patchItem(item.id, { status: "enviando", progress: 0, error: undefined });
    void doUpload(item);
  }

  // Limpeza dos objectURLs ao desmontar.
  useEffect(() => () => { itemsRef.current.forEach((i) => URL.revokeObjectURL(i.preview)); }, []);

  if (blobOn === false) {
    return (
      <div>
        <div className="alert aviso" style={{ marginTop: 4 }}>
          Envio da galeria ainda não ativado — falta conectar o armazenamento de arquivos na Vercel.
          {showUrlField ? " Por enquanto, cole os links das mídias no campo abaixo." : " Por enquanto, cole o link da imagem no campo abaixo."}
        </div>
        {showUrlField ? (
          <>
            <label>Links de mídia — uma URL por linha</label>
            <textarea
              rows={3}
              value={urlText}
              onChange={(e) => { setUrlText(e.target.value); emit(itemsRef.current, e.target.value); }}
              placeholder={"https://…/foto1.jpg\nhttps://…/foto2.jpg"}
            />
          </>
        ) : (
          <>
            <label>URL da imagem</label>
            <input
              value={singleUrl}
              onChange={(e) => { setSingleUrl(e.target.value); onChange(e.target.value.trim() ? [e.target.value.trim()] : []); }}
              placeholder="https://…"
            />
          </>
        )}
      </div>
    );
  }

  return (
    <div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*,video/*"
        multiple={!singleMode}
        style={{ display: "none" }}
        onChange={(e) => onPickFiles(e.target.files)}
      />
      <div
        className={`dropzone${drag ? " dragover" : ""}`}
        role="button"
        tabIndex={0}
        onClick={() => fileRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); onPickFiles(e.dataTransfer.files); }}
      >
        <div className="dz-title">Clique ou arraste</div>
        <div className="dz-sub">Imagens (.jpg, .png) ou Vídeos (.mp4) — até {MAX_FILE_MB} MB por arquivo, máx. {max} por post</div>
        <button
          type="button"
          className="btn sec small"
          style={{ marginTop: 10 }}
          disabled={blobOn === null}
          onClick={(e) => { e.stopPropagation(); fileRef.current?.click(); }}
        >
          Escolher da galeria do celular
        </button>
      </div>
      {err && <div className="alert erro">{err}</div>}
      {items.length > 0 && (
        <div className="mediagrid">
          {items.map((it) => (
            <div key={it.id} className="mediathumb">
              {it.kind === "video"
                ? <video src={it.preview} muted playsInline preload="metadata" />
                : <img src={it.preview} alt={it.name} />}
              <button type="button" className="mremove" title="Remover" onClick={() => removeItem(it.id)}>×</button>
              <div className="mname">{it.name}</div>
              {it.status === "enviando" && <span className="upstatus enviando">Enviando… {it.progress}%</span>}
              {it.status === "enviado" && <span className="upstatus ok">Enviado ✓</span>}
              {it.status === "erro" && (
                <>
                  <span className="upstatus erro">Erro no envio</span>
                  <button type="button" className="btn sec small" style={{ marginTop: 4 }} onClick={() => retry(it)}>Tentar de novo</button>
                </>
              )}
            </div>
          ))}
        </div>
      )}
      {showUrlField && (
        <>
          <label>Links de mídia — uma URL por linha</label>
          <textarea
            rows={3}
            value={urlText}
            onChange={(e) => { setUrlText(e.target.value); emit(itemsRef.current, e.target.value); }}
            placeholder={"https://…/foto1.jpg\nhttps://…/foto2.jpg"}
          />
          <p className="sub" style={{ margin: 0 }}>{value.length} de {max} mídias neste post.</p>
        </>
      )}
    </div>
  );
}
