"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Image as ImageIcon, Upload, X } from "lucide-react";
import { api } from "@/components/api";
import { uploadMediaFile } from "@/components/upload";
import {
  combineMediaUrls,
  contentTypeForFile,
  countMedia,
  validateUploadBatch,
  validateUploadFile,
  ACCEPT_ATTR,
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
  const [uploadOpen, setUploadOpen] = useState(false);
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
      // uploadMediaFile: envio direto com vigia anti-travamento + rota
      // alternativa pelo servidor para arquivos de até 4 MB. Nunca fica
      // preso em 0%: ou conclui, ou cai no estado de erro com "Tentar de novo".
      const url = await uploadMediaFile(item.file, (pct) => patchItem(item.id, { progress: pct }));
      patchItem(item.id, { status: "enviado", url, progress: 100 });
    } catch (e: any) {
      patchItem(item.id, { status: "erro", error: e?.message || "Falha no envio." });
    }
  }, [patchItem]);

  function onPickFiles(list: FileList | File[] | null) {
    // IMPORTANTE: copiar os arquivos ANTES de limpar o input. Quando a
    // origem é o clique (onChange do input), `list` é o FileList VIVO do
    // próprio input — limpar `input.value` esvazia esse mesmo FileList e
    // a seleção se perdia (o clique "não trazia a imagem"; o arrastar
    // funcionava porque dataTransfer.files é uma lista independente).
    const files = list ? Array.from(list) : [];
    if (fileRef.current) fileRef.current.value = "";
    if (!files.length) return;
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
      kind: contentTypeForFile(f.name, f.type).startsWith("video/") ? "video" : "image",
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

  const gridMode = !singleMode;
  return (
    <div>
      <input
        ref={fileRef}
        type="file"
        accept={ACCEPT_ATTR}
        multiple={!singleMode}
        style={{ display: "none" }}
        onChange={(e) => onPickFiles(e.target.files)}
      />
      {gridMode ? (
        <>
          <div
            className={`media-box${drag ? " dragover" : ""}`}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); onPickFiles(e.dataTransfer.files); }}
          >
            <div className="media-grid">
              {items.map((it, idx) => (
                <div key={it.id} className="media-tile">
                  {it.kind === "video"
                    ? <video src={it.preview} muted playsInline preload="metadata" />
                    : <img src={it.preview} alt={it.name} />}
                  <span className="media-cover-badge">{idx + 1}{idx === 0 ? " (Capa)" : ""}</span>
                  <button type="button" className="media-remove" title="Remover" aria-label={`Remover mídia ${idx + 1}`} onClick={() => removeItem(it.id)}>
                    <X size={15} strokeWidth={3} />
                  </button>
                  {it.status === "enviando" && <span className="media-status">Enviando… {it.progress}%</span>}
                  {it.status === "erro" && <span className="media-status erro">Erro no envio</span>}
                </div>
              ))}
              {items.length < max && (
                <button
                  type="button"
                  className="media-add"
                  disabled={blobOn === null}
                  title="Adicionar fotos ou vídeos"
                  aria-label="Adicionar fotos ou vídeos"
                  onClick={() => fileRef.current?.click()}
                >
                  <Upload size={22} color="#38bdf8" aria-hidden />
                </button>
              )}
            </div>
          </div>
          {items.filter((i) => i.status === "erro").map((it) => (
            <div key={`err-${it.id}`} className="row" style={{ marginBottom: 8 }}>
              <span className="sub" style={{ margin: 0 }}>{it.name}: {it.error || "falha no envio"}</span>
              <button type="button" className="btn sec small" onClick={() => retry(it)}>Tentar de novo</button>
            </div>
          ))}
        </>
      ) : (
        <>
        <div className="comment-upload-compact">
          <button
            type="button"
            className="comment-upload-box"
            disabled={blobOn === null}
            title="Arraste os arquivos aqui ou clique para fazer upload"
            aria-label="Anexar imagem ao comentário"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); onPickFiles(e.dataTransfer.files); }}
          >
            <Upload size={22} color="#38bdf8" aria-hidden />
          </button>
          <button
            type="button"
            className="comment-upload-toggle"
            aria-expanded={uploadOpen}
            aria-label="Mostrar opções de upload do comentário"
            onClick={() => setUploadOpen((o) => !o)}
          >
            <ChevronDown size={14} color="#a78bfa" aria-hidden />
          </button>
        </div>
        {uploadOpen && (
        <div
          className={`dropzone comment-dropzone${drag ? " dragover" : ""}`}
          role="button"
          tabIndex={0}
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); onPickFiles(e.dataTransfer.files); }}
        >
          <div className="dz-icon" aria-hidden><ImageIcon size={24} color="#a78bfa" aria-hidden /></div>
          <div className="dz-title">Arraste os arquivos aqui ou clique para fazer upload</div>
          <div className="dz-sub">Selecione 1 foto para anexar ao comentário</div>
          <div className="dz-sub">Todos os formatos de imagem (jpg, png, webp, gif, avif, bmp, svg) e vídeos (mp4, mov, webm) — até {MAX_FILE_MB} MB por arquivo</div>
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
        )}
        </>
      )}
      {err && <div className="alert erro">{err}</div>}
      {singleMode && items.length > 0 && (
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
                  {it.error && <div className="sub" style={{ margin: "2px 0 0", maxWidth: 220 }}>{it.error}</div>}
                  <button type="button" className="btn sec small" style={{ marginTop: 4 }} onClick={() => retry(it)}>Tentar de novo</button>
                </>
              )}
            </div>
          ))}
        </div>
      )}
      {showUrlField && (
        <details className="media-urls">
          <summary>Links de mídia — uma URL por linha</summary>
          <textarea
            rows={3}
            value={urlText}
            onChange={(e) => { setUrlText(e.target.value); emit(itemsRef.current, e.target.value); }}
            placeholder={"https://…/foto1.jpg\nhttps://…/foto2.jpg"}
          />
        </details>
      )}
    </div>
  );
}
