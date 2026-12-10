"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/components/api";
import { uploadMediaFile } from "@/components/upload";
import { fileExtension } from "@/lib/media";

// Cartão "Perfil": foto do usuário exibida no rodapé do menu lateral.
// O envio reutiliza o mesmo mecanismo de upload de mídia do Agendar Post
// (components/upload.ts → Vercel Blob) e guarda só a URL pública resultante
// na configuração "profile_photo_url". Sem foto, o menu mostra a inicial.
const IMAGE_EXTS = ["jpg", "jpeg", "png", "webp", "gif", "avif", "bmp", "svg"];

export default function ProfilePhotoCard() {
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api("/api/settings").then((d) => {
      setPhotoUrl(typeof d.profilePhotoUrl === "string" ? d.profilePhotoUrl : "");
    }).catch(() => setPhotoUrl(""));
  }, []);

  async function save(url: string): Promise<boolean> {
    const r = await api("/api/settings", {
      method: "POST",
      body: JSON.stringify({ profilePhotoUrl: url }),
    });
    return !!r.ok;
  }

  async function onFileChosen(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // permite escolher o mesmo arquivo de novo depois
    if (!file) return;
    const isImage = file.type.startsWith("image/") || IMAGE_EXTS.includes(fileExtension(file.name));
    if (!isImage) {
      setMsg({ tipo: "erro", texto: "Escolha um arquivo de imagem (foto) para o perfil." });
      return;
    }
    setBusy(true); setMsg(null); setProgress(0);
    try {
      const url = await uploadMediaFile(file, (pct) => setProgress(pct));
      if (await save(url)) {
        setPhotoUrl(url);
        setMsg({ tipo: "ok", texto: "Foto de perfil salva! Ela já aparece no menu lateral." });
      } else {
        setMsg({ tipo: "erro", texto: "A foto subiu, mas não foi possível salvar a configuração. Tente de novo." });
      }
    } catch (err: any) {
      setMsg({ tipo: "erro", texto: err?.message || "Não foi possível enviar a foto. Tente de novo." });
    }
    setProgress(null); setBusy(false);
  }

  async function removePhoto() {
    setBusy(true); setMsg(null);
    const okSaved = await save("");
    setBusy(false);
    if (okSaved) {
      setPhotoUrl("");
      setMsg({ tipo: "ok", texto: "Foto removida. O menu lateral voltou a mostrar a inicial." });
    } else {
      setMsg({ tipo: "erro", texto: "Não foi possível remover a foto agora." });
    }
  }

  if (photoUrl === null) return null;

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Perfil</h2>
      <p style={{ color: "var(--muted)" }}>
        Sua foto aparece no rodapé do menu lateral, ao lado do seu nome. Sem foto,
        o painel mostra a inicial “M”.
      </p>
      <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
        {photoUrl ? (
          <img
            src={photoUrl}
            alt="Sua foto de perfil"
            style={{ width: 72, height: 72, borderRadius: "50%", objectFit: "cover", flex: "none", border: "2px solid var(--border)" }}
          />
        ) : (
          <span
            aria-hidden="true"
            style={{
              display: "inline-flex", alignItems: "center", justifyContent: "center",
              width: 72, height: 72, borderRadius: "50%", flex: "none",
              background: "linear-gradient(135deg,#ac4bff,#625fff)", color: "#fff",
              fontWeight: 800, fontSize: 28,
            }}
          >
            M
          </span>
        )}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={onFileChosen}
          />
          <button className="btn" disabled={busy} onClick={() => fileRef.current?.click()}>
            {busy && progress !== null ? `Enviando… ${progress}%` : photoUrl ? "Trocar foto" : "Enviar foto"}
          </button>
          {photoUrl && (
            <button className="btn sec" disabled={busy} onClick={removePhoto}>
              Remover foto
            </button>
          )}
        </div>
      </div>
      {msg && <div className={`alert ${msg.tipo}`} style={{ marginTop: 12 }}>{msg.texto}</div>}
    </div>
  );
}
