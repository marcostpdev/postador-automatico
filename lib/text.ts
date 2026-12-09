// Funções puras de texto dos posts: spintax [a|b|c] e variáveis
// {nome} / {primeiro_nome} (estilo SocialSuite). Sem dependências.

// Resolve grupos de spintax [a|b|c] escolhendo uma alternativa de cada
// grupo. Suporta vários grupos no mesmo texto; sem aninhamento.
export function resolveSpintax(text: string, rng: () => number = Math.random): string {
  return text.replace(/\[([^\[\]]*)\]/g, (_match, inner: string) => {
    const options = inner.split("|");
    const idx = Math.min(options.length - 1, Math.max(0, Math.floor(rng() * options.length)));
    return options[idx];
  });
}

// Substitui {nome} e {primeiro_nome} (case-insensitive) pelos valores dados.
export function applyTemplateVars(
  text: string,
  vars: { nome?: string; primeiroNome?: string }
): string {
  let out = text;
  if (vars.nome !== undefined) out = out.replace(/\{nome\}/gi, vars.nome);
  if (vars.primeiroNome !== undefined) out = out.replace(/\{primeiro_nome\}/gi, vars.primeiroNome);
  return out;
}

// URL pública de um post no Facebook a partir do fb_post_id salvo no banco.
// O Facebook resolve o ID do objeto na raiz (facebook.com/{id}) e redireciona
// para a página canônica do post — vale tanto para posts de feed
// (fb_post_id no formato "{pagina}_{post}") quanto para o ID de uma foto
// (post de 1 foto, em que o fb_post_id é o ID da foto). Sem ID, devolve null.
export function facebookPostUrl(fbPostId?: string | null): string | null {
  const id = (fbPostId || "").trim();
  if (!id) return null;
  return `https://www.facebook.com/${id}`;
}

// Texto final de um post/comentário para uma página: spintax resolvido e
// variáveis preenchidas com o nome da página.
export function renderPostText(text: string, pageName: string, rng: () => number = Math.random): string {
  const primeiroNome = (pageName || "").trim().split(/\s+/)[0] || "";
  return applyTemplateVars(resolveSpintax(text, rng), { nome: pageName, primeiroNome });
}
