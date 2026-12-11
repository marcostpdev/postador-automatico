// Integração com a Meta Graph API (somente servidor).
// A base pode ser trocada pela variável META_GRAPH_BASE (usado nos testes com mock).
export const GRAPH_VERSION = "v21.0";

export function graphBase(): string {
  return (
    process.env.META_GRAPH_BASE ||
    `https://graph.facebook.com/${GRAPH_VERSION}`
  );
}

type FetchFn = typeof fetch;

export class MetaError extends Error {
  code?: number;
  // true quando a mensagem já é a versão amigável em pt-BR (segura para
  // mostrar ao usuário); false quando é a mensagem crua vinda da Meta.
  translated = false;
  constructor(message: string, code?: number) {
    super(message);
    this.code = code;
  }
}

function traduzErro(e: any): MetaError {
  const msg: string = e?.error?.message || e?.message || "Erro desconhecido da Meta";
  const code: number | undefined = e?.error?.code;
  if (code === 190) {
    const err = new MetaError("Token inválido ou expirado. Gere um token novo e tente novamente.", code);
    err.translated = true;
    return err;
  }
  if (code === 200 || code === 10) {
    // Inclui a mensagem ORIGINAL da Meta: é ela que diz qual permissão
    // falta de verdade (ex.: "(#200) Requires pages_manage_engagement
    // permission"). Sem isso o diagnóstico vira chute.
    const err = new MetaError(`Sem permissão para esta ação. A Meta respondeu: ${msg}`, code);
    err.translated = true;
    return err;
  }
  if (/client secret/i.test(msg)) {
    const err = new MetaError("A Meta recusou a Chave secreta (App Secret). Copie a chave inteira em Configurações → Básico do seu app e salve de novo.", code);
    err.translated = true;
    return err;
  }
  return new MetaError(msg, code);
}

// A Meta às vezes responde 200 (sem erro) mas sem criar nada — a resposta
// vem sem "id"/"post_id". Sem um ID confirmado, o post NÃO existe: tratamos
// como erro para o robô marcar o post como "falha" em vez de registrar um
// falso "publicado" que nunca apareceu na Página.
export const SEM_ID_MSG = "A Meta não confirmou a criação do post (resposta sem ID).";

function requirePostId(data: any): string {
  // Em foto única, a resposta traz id (da FOTO) e post_id (do POST): o post
  // é o alvo certo de comentários e do "Ver no Facebook" — post_id primeiro.
  const id = (data?.post_id || data?.id) as string | undefined;
  if (!id || !String(id).trim()) throw new MetaError(SEM_ID_MSG);
  return String(id);
}

export class MetaClient {
  private fetchFn: FetchFn;
  private base: string;
  constructor(fetchFn: FetchFn = fetch, base?: string) {
    this.fetchFn = fetchFn;
    this.base = base || graphBase();
  }

  private async request(path: string, params: Record<string, string>, method: "GET" | "POST" = "GET") {
    const url = new URL(`${this.base}${path}`);
    let body: URLSearchParams | undefined;
    if (method === "GET") {
      for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    } else {
      body = new URLSearchParams(params);
    }
    const res = await this.fetchFn(url.toString(), {
      method,
      body,
      headers: body ? { "Content-Type": "application/x-www-form-urlencoded" } : undefined,
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok || data?.error) throw traduzErro(data);
    return data;
  }

  get(path: string, token: string, extra: Record<string, string> = {}) {
    return this.request(path, { access_token: token, ...extra }, "GET");
  }
  post(path: string, token: string, params: Record<string, string> = {}) {
    return this.request(path, { access_token: token, ...params }, "POST");
  }

  // Valida App ID + Secret: pede um app access token e lê os dados do app.
  async validateApp(appId: string, appSecret: string) {
    const data = await this.request("/oauth/access_token", {
      client_id: appId,
      client_secret: appSecret,
      grant_type: "client_credentials",
    });
    const appToken: string = data.access_token;
    const app = await this.get(`/${appId}`, appToken, { fields: "id,name" });
    return { appId: app.id as string, appName: (app.name as string) || "" };
  }

  // Troca o código do login OAuth (Login do Facebook) por um token de
  // usuário curto. O redirect_uri precisa ser EXATAMENTE o usado no diálogo.
  async exchangeCodeForToken(appId: string, appSecret: string, code: string, redirectUri: string) {
    const data = await this.request("/oauth/access_token", {
      client_id: appId,
      client_secret: appSecret,
      redirect_uri: redirectUri,
      code,
    });
    return data.access_token as string;
  }

  // Troca o token curto do usuário por um de longa duração (~60 dias).
  async exchangeLongLivedToken(appId: string, appSecret: string, shortToken: string) {
    const { token } = await this.exchangeLongLivedTokenWithExpiry(appId, appSecret, shortToken);
    return token;
  }

  // Igual, mas devolvendo também quando o acesso expira (expires_in da
  // resposta). Sem expires_in, expiresAt vem null (desconhecido).
  async exchangeLongLivedTokenWithExpiry(appId: string, appSecret: string, shortToken: string) {
    const data = await this.request("/oauth/access_token", {
      grant_type: "fb_exchange_token",
      client_id: appId,
      client_secret: appSecret,
      fb_exchange_token: shortToken,
    });
    const expiresIn = Number(data.expires_in);
    return {
      token: data.access_token as string,
      expiresAt: Number.isFinite(expiresIn) && expiresIn > 0
        ? new Date(Date.now() + expiresIn * 1000)
        : null,
    };
  }

  // Consulta a expiração de um token já guardado (debug_token, com o
  // app token). expires_at=0 na Meta = não expira (ex.: usuário do
  // sistema). Nunca devolve o token nem o secret.
  async debugTokenExpiry(appId: string, appSecret: string, token: string) {
    const data = await this.request("/debug_token", {
      input_token: token,
      access_token: `${appId}|${appSecret}`,
    });
    const expiresAt = Number(data?.data?.expires_at);
    if (expiresAt === 0) return { expiresAt: null, neverExpires: true };
    if (Number.isFinite(expiresAt) && expiresAt > 0) {
      return { expiresAt: new Date(expiresAt * 1000), neverExpires: false };
    }
    return { expiresAt: null, neverExpires: false };
  }

  async me(token: string) {
    return this.get("/me", token, { fields: "id,name,picture" });
  }

  // Importa as Páginas administradas (me/accounts, seguindo paginação).
  async importPages(userToken: string) {
    const out: { id: string; name: string; category?: string; access_token: string }[] = [];
    let path = "/me/accounts";
    let params: Record<string, string> = { fields: "id,name,category,access_token", limit: "100" };
    for (let i = 0; i < 10; i++) {
      const data = await this.get(path, userToken, params);
      for (const p of data.data || []) out.push(p);
      const next: string | undefined = data?.paging?.next;
      if (!next) break;
      const u = new URL(next);
      path = u.pathname.replace(new RegExp(`^/${GRAPH_VERSION}`), "");
      params = {};
      u.searchParams.forEach((v, k) => { if (k !== "access_token") params[k] = v; });
    }
    return out;
  }

  async publishFeed(pageId: string, pageToken: string, opts: { message: string; link?: string }) {
    const params: Record<string, string> = { message: opts.message };
    if (opts.link) params.link = opts.link;
    const data = await this.post(`/${pageId}/feed`, pageToken, params);
    return requirePostId(data);
  }

  async publishPhoto(pageId: string, pageToken: string, opts: { imageUrl: string; caption?: string; published?: boolean }) {
    const params: Record<string, string> = { url: opts.imageUrl };
    if (opts.caption) params.caption = opts.caption;
    if (opts.published === false) params.published = "false";
    const data = await this.post(`/${pageId}/photos`, pageToken, params);
    return requirePostId(data);
  }

  // Várias fotos num post só: sobe unpublished e anexa no feed.
  async publishPhotoPost(pageId: string, pageToken: string, opts: { message: string; imageUrls: string[]; link?: string }) {
    if (opts.imageUrls.length === 1) {
      return this.publishPhoto(pageId, pageToken, { imageUrl: opts.imageUrls[0], caption: opts.message });
    }
    const mediaIds: string[] = [];
    for (const url of opts.imageUrls.slice(0, 10)) {
      const id = await this.publishPhoto(pageId, pageToken, { imageUrl: url, published: false });
      mediaIds.push(id);
    }
    const params: Record<string, string> = { message: opts.message };
    mediaIds.forEach((id, i) => { params[`attached_media[${i}]`] = JSON.stringify({ media_fbid: id }); });
    if (opts.link) params.link = opts.link;
    const data = await this.post(`/${pageId}/feed`, pageToken, params);
    return requirePostId(data);
  }

  // Vídeo (Reels usa a API de video_reels; aqui é melhor esforço via /videos).
  async publishVideo(pageId: string, pageToken: string, opts: { videoUrl: string; description?: string }) {
    const data = await this.post(`/${pageId}/videos`, pageToken, {
      file_url: opts.videoUrl,
      description: opts.description || "",
    });
    return requirePostId(data);
  }

  async comment(objectId: string, pageToken: string, opts: { message: string; imageUrl?: string }) {
    const params: Record<string, string> = { message: opts.message };
    if (opts.imageUrl) params.attachment_url = opts.imageUrl;
    const data = await this.post(`/${objectId}/comments`, pageToken, params);
    return data.id as string;
  }

  // Apaga um comentário pelo ID dele (mesma rota DELETE da Graph API).
  async deleteComment(commentId: string, pageToken: string) {
    return this.deletePost(commentId, pageToken);
  }

  async deletePost(postId: string, pageToken: string) {
    const url = new URL(`${this.base}/${postId}`);
    url.searchParams.set("access_token", pageToken);
    const res = await this.fetchFn(url.toString(), { method: "DELETE" });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok || data?.error) throw traduzErro(data);
    return true;
  }

  async pageInsights(pageId: string, pageToken: string, period = "day") {
    const data = await this.get(`/${pageId}/insights`, pageToken, {
      metric: "page_impressions_unique,page_post_engagements,page_fans,page_views_total,page_video_views,page_fan_adds_unique,page_fan_removes_unique",
      period,
    });
    const out: Record<string, number> = {};
    for (const m of data.data || []) {
      const v = m.values?.[m.values.length - 1]?.value;
      if (typeof v === "number") out[m.name] = v;
      else if (v && typeof v === "object") out[m.name] = Object.values(v).reduce((a: number, b: any) => a + (typeof b === "number" ? b : 0), 0);
    }
    const about = await this.get(`/${pageId}`, pageToken, { fields: "fan_count,followers_count,name" }).catch(() => ({}));
    return { metrics: { ...out, viewsTotal: out["page_views_total"] ?? 0, videoViews: out["page_video_views"] ?? 0 }, fanCount: about.fan_count ?? null, followersCount: about.followers_count ?? null };
  }

  async postInsights(postId: string, token: string): Promise<Record<string, number>> {
    try {
      const data = await this.get(`/${postId}/insights`, token, {
        metric: "post_impressions_unique,post_engaged_users,post_clicks,post_reactions_by_type_total",
      });
      const out: Record<string, number> = {};
      for (const m of data.data || []) {
        const v = m.values?.[m.values.length - 1]?.value;
        if (typeof v === "number") out[m.name] = v;
        else if (v && typeof v === "object") out[m.name] = Object.values(v).reduce((a: number, b: any) => a + (typeof b === "number" ? b : 0), 0);
      }
      return out;
    } catch { return {}; }
  }

  async pageConversations(pageId: string, pageToken: string) {
    const data = await this.get(`/${pageId}/conversations`, pageToken, {
      fields: "id,updated_time,senders,message_count",
      limit: "25",
    }).catch(() => ({ data: [] }));
    return data.data || [];
  }
}
