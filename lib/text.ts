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

// Texto final de um post/comentário para uma página: spintax resolvido e
// variáveis preenchidas com o nome da página.
export function renderPostText(text: string, pageName: string, rng: () => number = Math.random): string {
  const primeiroNome = (pageName || "").trim().split(/\s+/)[0] || "";
  return applyTemplateVars(resolveSpintax(text, rng), { nome: pageName, primeiroNome });
}
