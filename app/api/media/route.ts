import { requireAuth } from "@/lib/auth";
import { blobStorageEnabled, MAX_FILE_MB, MAX_MEDIA_PER_POST } from "@/lib/media";

// Status do envio pela galeria: a tela Agendar Post consulta esta rota para
// saber se o armazenamento de arquivos (Vercel Blob) já foi conectado.
// Sem o token do Blob, a área de upload mostra o aviso e as mídias por
// link seguem funcionando.
export async function GET() {
  const denied = await requireAuth();
  if (denied) return denied;
  return Response.json({
    ok: true,
    blobEnabled: blobStorageEnabled(),
    maxFileMb: MAX_FILE_MB,
    maxMedia: MAX_MEDIA_PER_POST,
  });
}
