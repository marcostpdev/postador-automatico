"use client";
import { upload } from "@vercel/blob/client";
import { canUseServerFallback, contentTypeForFile } from "@/lib/media";

// Envio de UM arquivo da galeria para o Vercel Blob, com duas rotas:
//
// 1. DIRETO (navegador → Blob, via token de /api/media/upload): vale para
//    qualquer tamanho até 60 MB. O SDK (@vercel/blob) tenta de novo até
//    10 vezes com espera crescente quando a rede falha e NÃO tem timeout —
//    se a conexão do aparelho com o armazenamento travar, o envio ficava
//    preso em "Enviando… 0%" para sempre. Por isso há um VIGIA aqui: se o
//    progresso não andar por STALL_MS (ou estourar o teto total), o envio
//    direto é abortado.
// 2. ALTERNATIVO (navegador → servidor → Blob, POST /api/media/direct):
//    entra automaticamente quando o direto falha/aborta e o arquivo tem
//    até 4 MB (limite do corpo das funções serverless). Fotos de galeria
//    quase sempre cabem — é a rota que destrava o caso mais comum.
// Se as duas rotas falharem, a função lança um erro legível e a tela mostra
// "Erro no envio" com o botão "Tentar de novo" — nunca fica travado.

const STALL_MS = 25_000; // sem andar o progresso por 25 s → considera travado
const HARD_TIMEOUT_MS = 240_000; // teto total do envio direto: 4 min

async function directUpload(file: File, onProgress: (pct: number) => void): Promise<string> {
  const controller = new AbortController();
  const startedAt = Date.now();
  let lastProgressAt = Date.now();
  let lastPct = -1;
  const watchdog = setInterval(() => {
    if (Date.now() - lastProgressAt > STALL_MS || Date.now() - startedAt > HARD_TIMEOUT_MS) {
      controller.abort();
    }
  }, 2_000);
  try {
    const blob = await upload(`posts/${file.name}`, file, {
      access: "public",
      handleUploadUrl: "/api/media/upload",
      contentType: contentTypeForFile(file.name, file.type),
      abortSignal: controller.signal,
      onUploadProgress: (p) => {
        const pct = Math.round(p.percentage);
        if (pct !== lastPct) {
          lastPct = pct;
          lastProgressAt = Date.now();
        }
        onProgress(pct);
      },
    });
    return blob.url;
  } finally {
    clearInterval(watchdog);
  }
}

// Envio pelo servidor com progresso REAL via XMLHttpRequest (fetch não
// expõe progresso de upload). Devolve a URL pública do arquivo.
function serverUpload(file: File, onProgress: (pct: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/media/direct");
    xhr.timeout = 120_000;
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let data: any = null;
      try {
        data = JSON.parse(xhr.responseText || "{}");
      } catch {
        /* resposta não-JSON cai no erro genérico abaixo */
      }
      if (xhr.status >= 200 && xhr.status < 300 && data?.url) {
        resolve(String(data.url));
      } else {
        reject(new Error(data?.error || `O envio alternativo falhou (HTTP ${xhr.status}).`));
      }
    };
    xhr.onerror = () => reject(new Error("Falha de rede no envio alternativo."));
    xhr.ontimeout = () => reject(new Error("O envio alternativo demorou demais e foi cancelado."));
    const form = new FormData();
    form.append("file", file);
    xhr.send(form);
  });
}

// Sobe o arquivo e devolve a URL pública. Lança Error com mensagem em
// pt-BR quando nenhuma rota funciona.
export async function uploadMediaFile(file: File, onProgress: (pct: number) => void): Promise<string> {
  try {
    return await directUpload(file, onProgress);
  } catch {
    // Direto falhou ou travou (vigia abortou): tenta pelo servidor se couber.
    if (canUseServerFallback(file.size)) {
      onProgress(0);
      return await serverUpload(file, onProgress);
    }
    throw new Error(
      "O envio não respondeu e o arquivo é grande demais para o envio alternativo. Verifique sua conexão e toque em “Tentar de novo”."
    );
  }
}
