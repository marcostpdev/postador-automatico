"use client";
import { useEffect, useRef, useState } from "react";
import { upload } from "@vercel/blob/client";
import { api } from "@/components/api";
import {
  combineMediaUrls,
  countMedia,
  validateUploadBatch,
  MAX_MEDIA_PER_POST,
  MAX_FILE_MB,
} from "@/lib/media";

type UploadedMedia = { url: string; name: string; kind: "image" | "video" };

export default function Agendar() {
  const [pages, setPages] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [sel, setSel] = useState<number[]>([]);
  const [message, setMessage] = useState("");
  const [link, setLink] = useState("");
  const [media, setMedia] = useState("");
  const [uploads, setUploads] = useState<UploadedMedia[]>([]);
  const [blobOn, setBlobOn] = useState<boolean | null>(null);
  const [uploading, setUploading] = useState(false);
  const [mediaMsg, setMediaMsg] = useState<any>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [postType, setPostType] = useState("feed");
  const [when, setWhen] = useState("");
  const [useGrid, setUseGrid] = useState(false);
  const [gridCount, setGridCount] = useState(1);
  const [firstComment, setFirstComment] = useState("");
  const [firstCommentImage, setFirstCommentImage] = useState("");
  const [secondComment, setSecondComment] = useState("");
  const [secondDelay, setSecondDelay] = useState(60);
  const [repeatEveryDays, setRepeatEveryDays] = useState(0);
  const [repeatUntil, setRepeatUntil] = useState("");
  const [deleteAfterRepeat, setDeleteAfterRepeat] = useState(false);
  const [msg, setMsg] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api("/api/accounts").then((d) => setPages(d.pages || []));
    api("/api/groups").then((d) => setGroups(d.groups || []));
    api("/api/media").then((d) => setBlobOn(!!d.blobEnabled)).catch(() => setBlobOn(false));
  }, []);

  function toggle(id: number) { setSel((s) => s.includes(id) ? s.filter((x) => x !== id) : [...s, id]); }
  function pickGroup(g: any) { setSel(g.pageIds || []); }

  const totalMedia = countMedia(uploads.length, media);

  async function onPickFiles(list: FileList | null) {
    if (fileRef.current) fileRef.current.value = "";
    if (!list || !list.length) return;
    const files = Array.from(list);
    setMediaMsg(null);
    const err = validateUploadBatch(
      files.map((f) => ({ name: f.name, size: f.size, type: f.type })),
      totalMedia
    );
    if (err) { setMediaMsg({ tipo: "erro", texto: err }); return; }
    setUploading(true);
    try {
      const novos: UploadedMedia[] = [];
      for (const f of files) {
        const blob = await upload(`posts/${f.name}`, f, {
          access: "public",
          handleUploadUrl: "/api/media/upload",
        });
        novos.push({ url: blob.url, name: f.name, kind: f.type.startsWith("video/") ? "video" : "image" });
      }
      setUploads((u) => [...u, ...novos]);
      setMediaMsg({ tipo: "ok", texto: `${novos.length} arquivo(s) enviado(s). Eles já entram neste post.` });
    } catch (e: any) {
      setMediaMsg({ tipo: "erro", texto: e?.message || "Não foi possível enviar o arquivo. Tente novamente." });
    }
    setUploading(false);
  }

  function removeUpload(url: string) { setUploads((u) => u.filter((x) => x.url !== url)); }

  async function submit() {
    setBusy(true); setMsg(null);
    const r = await api("/api/posts", { method: "POST", body: JSON.stringify({
      pageIds: sel, message, link: link || undefined,
      mediaUrls: combineMediaUrls(uploads.map((u) => u.url), media),
      postType, scheduledAt: useGrid ? undefined : when, useGrid, gridCount,
      firstComment: firstComment || undefined, firstCommentImage: firstCommentImage || undefined,
      secondComment: secondComment || undefined, secondCommentDelayMinutes: secondComment ? secondDelay : undefined,
      repeatEveryDays: repeatEveryDays || undefined, repeatUntil: repeatUntil || undefined, deleteAfterRepeat,
    })});
    setBusy(false);
    if (r.ok) { setMsg({ tipo: "ok", texto: `${r.created.length} post(s) agendado(s)! Veja em Fila de Posts.` }); }
    else setMsg({ tipo: "erro", texto: r.error });
  }

  return (
    <div>
      <h1>Agendar Post</h1>
      <p className="sub">Um post pode ir para várias Páginas e vários horários de uma vez (lote).</p>
      {msg && <div className={`alert ${msg.tipo}`}>{msg.texto}</div>}
      <div className="card">
        <h2>1 · Páginas</h2>
        {pages.length === 0 && <div className="empty">Nenhuma Página conectada. Vá em Contas Conectadas primeiro.</div>}
        {groups.length > 0 && <div className="row" style={{ marginBottom: 8 }}>
          {groups.map((g: any) => <button key={g.id} className="btn sec small" onClick={() => pickGroup(g)}>Conjunto: {g.name}</button>)}
        </div>}
        {pages.map((p: any) => (
          <label key={p.id} className="check"><input type="checkbox" checked={sel.includes(p.id)} onChange={() => toggle(p.id)} /> {p.name}</label>
        ))}
      </div>
      <div className="card">
        <h2>2 · Conteúdo</h2>
        <label>Tipo</label>
        <select value={postType} onChange={(e) => setPostType(e.target.value)}>
          <option value="feed">Feed</option><option value="reels">Reels (vídeo)</option><option value="story">Story (imagem)</option>
        </select>
        <label>Texto do post</label>
        <textarea rows={4} value={message} onChange={(e) => setMessage(e.target.value)} />
        <label>Link (opcional)</label>
        <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…" />
        <label>Mídias — da galeria do celular ou por link (1 a {MAX_MEDIA_PER_POST}, foto ou vídeo)</label>
        {blobOn === false ? (
          <div className="alert aviso" style={{ marginTop: 4 }}>
            Envio da galeria ainda não ativado — falta conectar o armazenamento de arquivos na Vercel.
            Por enquanto, cole os links das mídias no campo abaixo.
          </div>
        ) : (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,video/*"
              multiple
              style={{ display: "none" }}
              onChange={(e) => onPickFiles(e.target.files)}
            />
            <button
              type="button"
              className="uploadbtn"
              disabled={uploading || blobOn === null}
              onClick={() => fileRef.current?.click()}
            >
              {uploading ? "Enviando arquivos…" : "Escolher da galeria do celular"}
            </button>
            <p className="sub" style={{ margin: "0 0 6px" }}>
              Fotos e vídeos do seu aparelho, até {MAX_FILE_MB} MB por arquivo. Dá para misturar com os links abaixo.
            </p>
          </>
        )}
        {mediaMsg && <div className={`alert ${mediaMsg.tipo}`}>{mediaMsg.texto}</div>}
        {uploads.length > 0 && (
          <div className="mediagrid">
            {uploads.map((u) => (
              <div key={u.url} className="mediathumb">
                {u.kind === "video"
                  ? <video src={u.url} muted playsInline preload="metadata" />
                  : <img src={u.url} alt={u.name} />}
                <button type="button" className="mremove" title="Remover" onClick={() => removeUpload(u.url)}>×</button>
                <div className="mname">{u.name}</div>
              </div>
            ))}
          </div>
        )}
        <label>Links de mídia — uma URL por linha</label>
        <textarea rows={3} value={media} onChange={(e) => setMedia(e.target.value)} placeholder={"https://…/foto1.jpg\nhttps://…/foto2.jpg"} />
        <p className="sub" style={{ margin: 0 }}>{totalMedia} de {MAX_MEDIA_PER_POST} mídias neste post.</p>
      </div>
      <div className="card">
        <h2>3 · Horário</h2>
        <label className="check"><input type="checkbox" checked={useGrid} onChange={(e) => setUseGrid(e.target.checked)} /> Usar a grade de horários (definida em Configurações)</label>
        {useGrid ? (
          <div><label>Quantos posts gerar na grade</label><input type="number" min={1} max={30} value={gridCount} onChange={(e) => setGridCount(Number(e.target.value))} /></div>
        ) : (
          <div><label>Data e hora</label><input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></div>
        )}
      </div>
      <div className="card">
        <h2>4 · Comentários automáticos</h2>
        <label>Primeiro comentário (logo após publicar)</label>
        <textarea rows={2} value={firstComment} onChange={(e) => setFirstComment(e.target.value)} />
        <label>Imagem do primeiro comentário (URL, opcional)</label>
        <input value={firstCommentImage} onChange={(e) => setFirstCommentImage(e.target.value)} />
        <label>Segundo comentário (opcional)</label>
        <textarea rows={2} value={secondComment} onChange={(e) => setSecondComment(e.target.value)} />
        <label>Publicar o 2º comentário após (minutos)</label>
        <input type="number" min={1} value={secondDelay} onChange={(e) => setSecondDelay(Number(e.target.value))} />
      </div>
      <div className="card">
        <h2>5 · Repetir post</h2>
        <div className="row">
          <div className="col"><label>Repetir a cada (dias) — 0 = não repetir</label><input type="number" min={0} value={repeatEveryDays} onChange={(e) => setRepeatEveryDays(Number(e.target.value))} /></div>
          <div className="col"><label>Repetir até</label><input type="date" value={repeatUntil} onChange={(e) => setRepeatUntil(e.target.value)} /></div>
        </div>
        <label className="check"><input type="checkbox" checked={deleteAfterRepeat} onChange={(e) => setDeleteAfterRepeat(e.target.checked)} /> Excluir o post anterior do Facebook ao repetir</label>
      </div>
      <button className="btn" disabled={busy || uploading || !sel.length} onClick={submit}>{busy ? "Agendando…" : "Agendar post"}</button>
    </div>
  );
}
