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

// O armazenamento de arquivos (Vercel Blob) está conectado?
// Sem BLOB_READ_WRITE_TOKEN, a área de upload da galeria fica desativada
// com aviso — e o campo de URLs continua funcionando normalmente.
export function blobStorageEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return !!env.BLOB_READ_WRITE_TOKEN;
}

export type UploadCandidate = { name: string; size: number; type: string };

// Valida UM arquivo escolhido na galeria. Devolve a mensagem de erro em
// pt-BR, ou null quando o arquivo pode subir.
export function validateUploadFile(file: UploadCandidate): string | null {
  if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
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
