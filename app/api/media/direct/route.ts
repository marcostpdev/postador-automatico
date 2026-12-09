import { put } from "@vercel/blob";
import { requireAuth } from "@/lib/auth";
import {
  blobReadWriteToken,
  blobStorageEnabled,
  contentTypeForFile,
  validateUploadFile,
  SERVER_UPLOAD_MAX_BYTES,
  SERVER_UPLOAD_MAX_MB,
} from "@/lib/media";

// Envio ALTERNATIVO de mídia pelo servidor (Agendar Post / Em Lote).
// O caminho normal é o navegador subir direto para o Vercel Blob; quando
// esse envio trava ou falha na rede do usuário, o cliente tenta por aqui:
// o arquivo vem no corpo da requisição e ESTA função o grava no Blob com
// a chave do servidor. Como o arquivo passa pela função serverless, o teto
// é o limite de corpo da Vercel (~4,5 MB) — aceitamos até 4 MB, que cobre
// praticamente toda foto de galeria (.jpg/.png/.webp). Arquivos maiores
// continuam pelo envio direto (até 60 MB).
export async function POST(req: Request): Promise<Response> {
  const denied = await requireAuth();
  if (denied) return denied;
  if (!blobStorageEnabled()) {
    return Response.json(
      {
        error:
          "O envio da galeria ainda não está ativado: falta conectar o armazenamento de arquivos (Blob) na Vercel.",
      },
      { status: 400 }
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: "Pedido de upload inválido." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "Nenhum arquivo foi recebido." }, { status: 400 });
  }
  if (file.size > SERVER_UPLOAD_MAX_BYTES) {
    return Response.json(
      {
        error: `“${file.name}” é grande demais para o envio alternativo (máx. ${SERVER_UPLOAD_MAX_MB} MB por aqui). Ele precisa ir pelo envio direto — verifique sua conexão e tente de novo.`,
      },
      { status: 413 }
    );
  }
  const ferr = validateUploadFile({ name: file.name, size: file.size, type: file.type });
  if (ferr) {
    return Response.json({ error: ferr }, { status: 400 });
  }

  try {
    const blob = await put(`posts/${file.name}`, file, {
      access: "public",
      addRandomSuffix: true,
      contentType: contentTypeForFile(file.name, file.type),
      // Token explícito do store público (PUBLIC_BLOB_READ_WRITE_TOKEN,
      // fallback BLOB_READ_WRITE_TOKEN) — o put() por padrão só enxerga
      // BLOB_READ_WRITE_TOKEN, que é o store privado antigo.
      token: blobReadWriteToken(),
    });
    return Response.json({ ok: true, url: blob.url });
  } catch (e: any) {
    return Response.json(
      { error: e?.message || "Não foi possível enviar o arquivo. Tente novamente." },
      { status: 502 }
    );
  }
}
