import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { isAuthenticated } from "@/lib/auth";
import { blobReadWriteToken, blobStorageEnabled, MAX_FILE_BYTES } from "@/lib/media";

// Token de upload da galeria (Agendar Post).
// O navegador sobe o arquivo DIRETO para o Vercel Blob usando um token de
// curta duração gerado aqui — o arquivo NÃO passa por esta função, então o
// limite de ~4,5 MB de requisição das funções serverless não se aplica
// (o teto por arquivo é 60 MB, definido em lib/media.ts e reforçado no
// token). Só quem está logado no painel recebe token.
export async function POST(req: Request): Promise<Response> {
  if (!blobStorageEnabled()) {
    return Response.json(
      {
        error:
          "O envio da galeria ainda não está ativado: falta conectar o armazenamento de arquivos (Blob) na Vercel. As mídias por link continuam funcionando.",
      },
      { status: 400 }
    );
  }
  const body = (await req.json().catch(() => null)) as HandleUploadBody | null;
  if (!body) {
    return Response.json({ error: "Pedido de upload inválido." }, { status: 400 });
  }
  try {
    const result = await handleUpload({
      body,
      request: req,
      // Token explícito: o store público atual usa PUBLIC_BLOB_READ_WRITE_TOKEN
      // (com fallback p/ BLOB_READ_WRITE_TOKEN). Sem isto, o SDK leria só a
      // variável padrão e miraria o store privado antigo, onde o acesso
      // público é recusado ("Cannot use public access on a private store").
      token: blobReadWriteToken(),
      onBeforeGenerateToken: async () => {
        if (!(await isAuthenticated())) {
          throw new Error("Não autenticado. Faça login no painel para enviar arquivos.");
        }
        return {
          allowedContentTypes: ["image/*", "video/*"],
          maximumSizeInBytes: MAX_FILE_BYTES,
          addRandomSuffix: true,
        };
      },
      onUploadCompleted: async () => {
        // Nada a salvar aqui: a URL pública do arquivo volta para o navegador
        // e entra na lista de mídias do post ao agendar.
      },
    });
    return Response.json(result);
  } catch (e: any) {
    return Response.json(
      { error: e?.message || "Não foi possível enviar o arquivo. Tente novamente." },
      { status: 400 }
    );
  }
}
