"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { upload } from "@vercel/blob/client";
import { api } from "@/components/api";
import { validateUploadFile, MAX_FILE_MB } from "@/lib/media";

export type BatchItem = {
  id: number;
  name: string;
  kind: "image" | "video";
  preview: string;
  status: "enviando" | "enviado" | "erro";
  progress: number;
  url?: string;
  caption: string;
  error?: string;
};

let nextId = 1;

// Upload em lote: cada arquivo vira UM post (item) com prévia instantânea
// via objectURL e legenda editável. onChange reporta a lista completa.
export default function BatchUploader({
  onChange,
  onBusyChange,
}: {
  onChange: (items: BatchItem[]) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [items, setItems] = useState<BatchItem[]>([]);
  const [blobOn, setBlobOn] = useState<boolean | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef<BatchItem[]>([]);

  useEffect(() => {
    api("/api/media").then((d) => setBlobOn(!!d.blobEnabled)).catch(() => setBlobOn(false));
  }, []);

  const emit = useCallback((next: BatchItem[]) => {
    itemsRef.current = next;
    setItems(next);
    onChange(next);
    if (onBusyChange) onBusyChange(next.some((i) => i.status === "enviando"));
  }, [onChange, onBusyChange]);

  const patchItem = useCallback((id: number, patch: Partial<BatchItem>) => {
    emit(itemsRef.current.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }, [emit]);

  const doUpload = useCallback(async (item: BatchItem & { file: File }) => {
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

  const filesRef = useRef(new Map<number, File>());

  function onPickFiles(list: FileList | File[] | null) {
    if (fileRef.current) fileRef.current.value = "";
    if (!list || !list.length) return;
    setErr(null);
    const files = Array.from(list);
    for (const f of files) {
      const ferr = validateUploadFile({ name: f.name, size: f.size, type: f.type });
      if (ferr) { setErr(ferr); return; }
    }
    const novos: BatchItem[] = files.map((f) => {
      const id = nextId++;
      filesRef.current.set(id, f);
      return {
        id,
        name: f.name,
        kind: f.type.startsWith("video/") ? "video" as const : "image" as const,
        preview: URL.createObjectURL(f),
        status: "enviando" as const,
        progress: 0,
        caption: "",
      };
    });
    emit([...itemsRef.current, ...novos]);
    novos.forEach((n) => { void doUpload({ ...n, file: filesRef.current.get(n.id)! }); });
  }

  function removeItem(id: number) {
    const it = itemsRef.current.find((i) => i.id === id);
    if (it) URL.revokeObjectURL(it.preview);
    filesRef.current.delete(id);
    emit(itemsRef.current.filter((i) => i.id !== id));
  }

  function retry(item: BatchItem) {
    const file = filesRef.current.get(item.id);
    if (!file) return;
    patchItem(item.id, { status: "enviando", progress: 0, error: undefined });
    void doUpload({ ...item, file });
  }

  useEffect(() => () => { itemsRef.current.forEach((i) => URL.revokeObjectURL(i.preview)); }, []);

  if (blobOn === false) {
    return (
      <div className="alert aviso">
        Envio da galeria ainda não ativado — falta conectar o armazenamento de arquivos na Vercel.
        O modo Em Lote precisa do envio de arquivos; use o Post Único com links de mídia por enquanto.
      </div>
    );
  }

  return (
    <div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*,video/*"
        multiple
        style={{ display: "none" }}
        onChange={(e) => onPickFiles(e.target.files)}
      />
      <label>Adicionar Mídia (Foto ou Vídeo)</label>
      <div
        className={`dropzone${drag ? " dragover" : ""}`}
        role="button"
        tabIndex={0}
        onClick={() => fileRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); onPickFiles(e.dataTransfer.files); }}
      >
        <div className="dz-title">Arraste ou clique para escolher</div>
        <div className="dz-sub">Imagens (.jpg, .png) ou Vídeos (.mp4) — até {MAX_FILE_MB} MB por arquivo. Cada arquivo vira um post.</div>
      </div>
      {err && <div className="alert erro">{err}</div>}
      {items.length > 0 && (
        <>
          <h3>OS POSTS — {items.length} {items.length === 1 ? "item" : "itens"}</h3>
          {items.map((it, idx) => (
            <div key={it.id} className="batchitem">
              {it.kind === "video"
                ? <video src={it.preview} muted playsInline preload="metadata" />
                : <img src={it.preview} alt={it.name} />}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <strong style={{ fontSize: 14 }}>#{idx + 1} · {it.name}</strong>
                  <button type="button" className="btn danger small" onClick={() => removeItem(it.id)}>Remover</button>
                </div>
                {it.status === "enviando" && <span className="upstatus enviando">Enviando… {it.progress}%</span>}
                {it.status === "enviado" && <span className="upstatus ok">Enviado ✓</span>}
                {it.status === "erro" && (
                  <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                    <span className="upstatus erro">Erro no envio</span>
                    <button type="button" className="btn sec small" onClick={() => retry(it)}>Tentar de novo</button>
                  </span>
                )}
                <textarea
                  rows={2}
                  placeholder="Legenda deste post..."
                  value={it.caption}
                  onChange={(e) => patchItem(it.id, { caption: e.target.value })}
                  style={{ marginTop: 8, marginBottom: 0 }}
                />
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
