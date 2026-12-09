// Regras de mídia dos posts — funções puras, usadas no cliente (Agendar),
// no servidor e nos testes. Sem dependências de ambiente.
//
// Duas origens de mídia, misturáveis no mesmo post:
//  1. URLs coladas (uma por linha) — como sempre foi.
//  2. Arquivos enviados da galeria do aparelho — o navegador sobe direto
//     para o Vercel Blob e o post guarda a URL pública resultante.
// Nos dois casos o post salva uma lista única de URLs (posts.mediaUrls) e o
// robô publica do mesmo jeito: a Graph API busca a URL pública (foto) ou
// recebe a URL como file_url (vídeo).

export const MAX_MEDIA_PER_POST = 10;
export const MAX_FILE_BYTES = 60 * 1024 * 1024; // 60 MB por arquivo
export const MAX_FILE_MB = 60;

// Teto do envio ALTERNATIVO pelo servidor (POST /api/media/direct): o arquivo
// passa pela função serverless, cujo corpo de requisição na Vercel é ~4,5 MB.
// Fotos de galeria (jpg/png/webp) quase sempre ficam abaixo disso; vídeos e
// arquivos maiores usam o envio direto navegador→Blob.
export const SERVER_UPLOAD_MAX_BYTES = 4 * 1024 * 1024; // 4 MB
export const SERVER_UPLOAD_MAX_MB = 4;

// accept do <input type="file">: além de image/* e video/*, as extensões
// explícitas ajudam os seletores de arquivo (principalmente Android) a
// enxergar .webp/.mp4 que às vezes vêm sem MIME confiável.
// TODOS os formatos de imagem entram: jpg, jpeg, png, webp, gif, avif,
// bmp e svg — e os vídeos mp4, m4v, mov e webm. Nada de recusar imagem
// por formato.
export const ACCEPT_ATTR =
  "image/*,video/*,.jpg,.jpeg,.png,.webp,.gif,.avif,.bmp,.svg,.mp4,.m4v,.mov,.webm";

// Extensão → MIME, para arquivos cujo navegador não informa o tipo
// (type vazio ou application/octet-stream — acontece com .webp em alguns
// aparelhos). Sem isso, a validação e o Blob recusariam um arquivo válido.
// Nota sobre SVG: ele é aceito como imagem; scripts dentro de um SVG NÃO
// executam quando a imagem é exibida via <img> (prévia do painel e post),
// e o arquivo fica hospedado no domínio separado do Blob — por isso o
// aceite é seguro neste fluxo.
export const EXT_CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  bmp: "image/bmp",
  svg: "image/svg+xml",
  avif: "image/avif",
  mp4: "video/mp4",
  m4v: "video/x-m4v",
  mov: "video/quicktime",
  webm: "video/webm",
};

export function fileExtension(name: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(name || "");
  return m ? m[1].toLowerCase() : "";
}

// MIME efetivo do arquivo: usa o tipo do navegador; se ele vier vazio ou
// genérico, deduz pela extensão.
export function contentTypeForFile(name: string, type: string): string {
  if (type && type !== "application/octet-stream") return type;
  return EXT_CONTENT_TYPES[fileExtension(name)] || type || "application/octet-stream";
}

// É foto ou vídeo? Aceita pelo MIME e, na falta dele, pela extensão.
export function isMediaFile(name: string, type: string): boolean {
  if (type.startsWith("image/") || type.startsWith("video/")) return true;
  return fileExtension(name) in EXT_CONTENT_TYPES;
}

// O arquivo cabe no envio alternativo pelo servidor?
export function canUseServerFallback(size: number): boolean {
  return size > 0 && size <= SERVER_UPLOAD_MAX_BYTES;
}

// Token de leitura/escrita do Vercel Blob.
// O store ATUAL ("postador-midia-public") é PÚBLICO e foi conectado com o
// prefixo PUBLIC_BLOB, então o token dele chega como
// PUBLIC_BLOB_READ_WRITE_TOKEN. O store antigo era privado e o código
// enviando com acesso público falhava ("Cannot use public access on a
// private store") — por isso o token novo tem PRIORIDADE e
// BLOB_READ_WRITE_TOKEN fica só como reserva (fallback).
// As chamadas do SDK (put, handleUpload) recebem este token
// EXPLICITAMENTE, porque por padrão elas só enxergam BLOB_READ_WRITE_TOKEN.
export function blobReadWriteToken(
  env: Record<string, string | undefined> = process.env
): string | undefined {
  return env.PUBLIC_BLOB_READ_WRITE_TOKEN || env.BLOB_READ_WRITE_TOKEN || undefined;
}

// O armazenamento de arquivos (Vercel Blob) está conectado?
// Sem nenhum token, a área de upload da galeria fica desativada
// com aviso — e o campo de URLs continua funcionando normalmente.
export function blobStorageEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return !!blobReadWriteToken(env);
}

export type UploadCandidate = { name: string; size: number; type: string };

// Valida UM arquivo escolhido na galeria. Devolve a mensagem de erro em
// pt-BR, ou null quando o arquivo pode subir.
export function validateUploadFile(file: UploadCandidate): string | null {
  if (!isMediaFile(file.name, file.type)) {
    return `“${file.name}” não é foto nem vídeo. Escolha um arquivo de imagem ou vídeo.`;
  }
  if (file.size > MAX_FILE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1).replace(".", ",");
    return `“${file.name}” tem ${mb} MB e passa do limite de ${MAX_FILE_MB} MB por arquivo.`;
  }
  if (file.size === 0) {
    return `“${file.name}” está vazio. Escolha outro arquivo.`;
  }
  return null;
}

// Valida uma leva de arquivos somando o que já está no post (uploads
// anteriores + URLs coladas). Devolve o primeiro erro em pt-BR, ou null.
export function validateUploadBatch(
  files: UploadCandidate[],
  alreadyInPost: number
): string | null {
  if (alreadyInPost + files.length > MAX_MEDIA_PER_POST) {
    return `Um post pode ter no máximo ${MAX_MEDIA_PER_POST} mídias (galeria + links juntos). Você já tem ${alreadyInPost} e tentou adicionar ${files.length}.`;
  }
  for (const f of files) {
    const err = validateUploadFile(f);
    if (err) return err;
  }
  return null;
}

// Monta a lista final de mídias do post: primeiro as URLs dos arquivos
// enviados da galeria, depois as URLs coladas (uma por linha), sem linhas
// vazias nem repetidas, limitada ao máximo por post.
export function combineMediaUrls(uploadedUrls: string[], urlText: string): string[] {
  const fromText = urlText
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  const all = [...uploadedUrls.map((u) => u.trim()).filter(Boolean), ...fromText];
  return [...new Set(all)].slice(0, MAX_MEDIA_PER_POST);
}

// Quantas mídias o post já tem (uploads + linhas de URL não vazias) — usado
// para validar a próxima leva da galeria antes de subir.
export function countMedia(uploadedCount: number, urlText: string): number {
  const lines = urlText.split("\n").map((s) => s.trim()).filter(Boolean).length;
  return uploadedCount + lines;
}
