import { put } from "@vercel/blob";
import { requireApiAuth } from "@/lib/auth";
import {
  blobReadWriteToken,
  blobStorageEnabled,
  contentTypeForFile,
  validateUploadFile,
  SERVER_UPLOAD_MAX_BYTES,
  SERVER_UPLOAD_MAX_MB,
} from "@/lib/media";

// Upload de mídia do app de celular: a foto/vídeo da galeria vem no corpo
// da requisição (multipart) e esta função grava no Vercel Blob, devolvendo
// a URL pública que entra no post — equivalente mobile de
// /api/media/direct (o envio direto navegador→Blob do painel depende do
// cookie de sessão). Como o arquivo passa pela função serverless, o teto
// é ~4 MB (limite de corpo da Vercel); o app reduz as fotos antes de
// enviar. Vídeos grandes ficam para a Fase 2 (envio direto ao Blob).
export async function POST(req: Request): Promise<Response> {
  const denied = requireApiAuth(req);
  if (denied) return denied;
  if (!blobStorageEnabled()) {
    return Response.json(
      { ok: false, error: "O envio da galeria ainda não está ativado: falta conectar o armazenamento de arquivos (Blob) na Vercel." },
      { status: 400 }
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ ok: false, error: "Pedido de upload inválido." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) {
    return Response.json({ ok: false, error: "Nenhum arquivo foi recebido." }, { status: 400 });
  }
  if (file.size > SERVER_UPLOAD_MAX_BYTES) {
    return Response.json(
      { ok: false, error: `“${file.name}” é grande demais para enviar pelo app (máx. ${SERVER_UPLOAD_MAX_MB} MB). Fotos são reduzidas automaticamente; vídeos grandes ainda não são suportados no app.` },
      { status: 413 }
    );
  }
  const ferr = validateUploadFile({ name: file.name, size: file.size, type: file.type });
  if (ferr) {
    return Response.json({ ok: false, error: ferr }, { status: 400 });
  }

  try {
    const blob = await put(`posts/${file.name}`, file, {
      access: "public",
      addRandomSuffix: true,
      contentType: contentTypeForFile(file.name, file.type),
      token: blobReadWriteToken(),
    });
    return Response.json({ ok: true, url: blob.url });
  } catch (e: any) {
    return Response.json(
      { ok: false, error: e?.message || "Não foi possível enviar o arquivo. Tente novamente." },
      { status: 502 }
    );
  }
}
