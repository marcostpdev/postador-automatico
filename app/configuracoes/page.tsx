"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import PauseControls from "@/components/PauseControls";
import ProfilePhotoCard from "@/components/ProfilePhotoCard";
import GuiaConteudo from "@/components/GuiaConteudo";

export default function Configuracoes() {
  const [appId, setAppId] = useState("");
  const [appSecret, setAppSecret] = useState("");
  const [hasSecret, setHasSecret] = useState(false);
  const [loginConfigId, setLoginConfigId] = useState("");
  const [grid, setGrid] = useState("");
  const [bioTitle, setBioTitle] = useState("");
  const [bioDesc, setBioDesc] = useState("");
  const [msg, setMsg] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [setupMsg, setSetupMsg] = useState("");
  const [cronUrl, setCronUrl] = useState("");
  const [cronSecret, setCronSecret] = useState("");
  const [cronSecretSet, setCronSecretSet] = useState(false);
  const [showCronSecret, setShowCronSecret] = useState(false);
  const [lastRun, setLastRun] = useState<any>(null);
  const [copyMsg, setCopyMsg] = useState("");
  // Abas: "geral" (configurações) e "guia" (Guia da API Meta).
  // A aba inicial vem da URL (?aba=guia), pra links antigos caírem nela.
  const [aba, setAba] = useState<"geral" | "guia">("geral");

  useEffect(() => {
    if (new URLSearchParams(location.search).get("aba") === "guia") setAba("guia");
  }, []);

  function trocarAba(nova: "geral" | "guia") {
    setAba(nova);
    history.replaceState(null, "", nova === "guia" ? "/configuracoes?aba=guia" : "/configuracoes");
  }

  useEffect(() => {
    api("/api/settings").then((d) => {
      setAppId(d.appId || ""); setHasSecret(!!d.hasSecret);
      setLoginConfigId(d.loginConfigId || "");
      setGrid(d.scheduleGrid || ""); setBioTitle(d.bioTitle || ""); setBioDesc(d.bioDescription || "");
      setCronUrl(d.cronUrl || ""); setCronSecret(d.cronSecret || "");
      setCronSecretSet(!!d.cronSecretSet); setLastRun(d.lastRobotRun || null);
    });
  }, []);

  async function saveApi() {
    setBusy(true); setMsg(null);
    const r = await api("/api/settings", { method: "POST", body: JSON.stringify({ appId, appSecret, loginConfigId }) });
    setBusy(false);
    if (r.ok) { setMsg({ tipo: "ok", texto: r.message }); setAppSecret(""); setHasSecret(true); }
    else setMsg({ tipo: "erro", texto: r.error }); // em caso de erro, os campos NÃO são apagados
  }
  async function saveOthers() {
    const r = await api("/api/settings", { method: "POST", body: JSON.stringify({ scheduleGrid: grid, bioTitle, bioDescription: bioDesc }) });
    setMsg(r.ok ? { tipo: "ok", texto: "Configurações salvas." } : { tipo: "erro", texto: r.error });
  }
  const cronFullUrl = cronUrl ? `${cronUrl}?secret=${cronSecret}` : "";
  const cronMaskedUrl = cronUrl ? `${cronUrl}?secret=••••••••` : "";
  async function copyCronUrl() {
    try {
      await navigator.clipboard.writeText(cronFullUrl);
      setCopyMsg("URL copiada! Cole no cron-job.org.");
    } catch {
      setCopyMsg("Não consegui copiar automaticamente — clique em Mostrar e copie manualmente.");
    }
  }
  async function setup() {
    setSetupMsg("Criando tabelas…");
    const r = await api("/api/setup", { method: "POST" });
    setSetupMsg(r.ok ? "Tabelas prontas!" : `Erro: ${r.error}`);
  }

  return (
    <div>
      <h1>Configurações</h1>
      <p className="sub">Credenciais do seu app da Meta e preferências do painel.</p>
      <div className="tabs" role="tablist" aria-label="Seções das Configurações">
        <button type="button" role="tab" aria-selected={aba === "geral"} className={`tab${aba === "geral" ? " active" : ""}`} onClick={() => trocarAba("geral")}>Geral</button>
        <button type="button" role="tab" aria-selected={aba === "guia"} className={`tab${aba === "guia" ? " active" : ""}`} onClick={() => trocarAba("guia")}>Guia da API Meta</button>
      </div>
      {aba === "guia" ? <GuiaConteudo /> : <>
      {msg && <div className={`alert ${msg.tipo}`}>{msg.texto}</div>}
      <PauseControls />
      <ProfilePhotoCard />
      <div className="card">
        <h2>Passo 1 · App da Meta (API)</h2>
        <p style={{ color: "var(--muted)" }}>Ao salvar, o painel confere o App ID e a Chave secreta direto na Meta e só salva se estiverem certos. Veja o passo a passo no <a href="/configuracoes?aba=guia">Guia da API Meta</a>.</p>
        <label>App ID</label>
        <input value={appId} onChange={(e) => setAppId(e.target.value)} placeholder="Ex.: 123456789012345" />
        <label>Chave secreta (App Secret) {hasSecret && "— já salva; preencha só se for trocar"}</label>
        <input type="password" value={appSecret} onChange={(e) => setAppSecret(e.target.value)} placeholder={hasSecret ? "••••••••••" : "Cole a chave inteira"} />
        <label>ID de configuração do Login para Empresas (config_id) — opcional</label>
        <input value={loginConfigId} onChange={(e) => setLoginConfigId(e.target.value)} placeholder="Ex.: 1234567890123456 (só para apps com Login para Empresas)" />
        <p className="helptext">Se o seu app usa <b>Login do Facebook para Empresas</b>, o botão “Adicionar conta” só funciona com este ID: crie a configuração no app (Login do Facebook para Empresas → Configurações → Criar configuração, com token de usuário, ativos Páginas e as 4 permissões de Páginas), copie o ID da configuração e cole aqui. Sem ele, o login usa o fluxo clássico. O passo a passo completo está no <a href="/configuracoes?aba=guia">Guia da API Meta</a>, Passo 2.</p>
        <button className="btn" disabled={busy} onClick={saveApi}>{busy ? "Validando na Meta…" : "Salvar e validar"}</button>
      </div>
      <div className="card">
        <h2>Grade de horários (geral/reserva)</h2>
        <p className="helptext">As grades por Página ficam em Contas Conectadas → botão Horários de cada Página; esta grade geral é usada quando a Página não tem grade própria.</p>
        <label>Horários separados por vírgula (usados na opção “grade” do Agendar Post)</label>
        <input value={grid} onChange={(e) => setGrid(e.target.value)} placeholder="09:00,12:30,19:00" />
        <h2 style={{ marginTop: 18 }}>Link na Bio</h2>
        <label>Título do perfil</label>
        <input value={bioTitle} onChange={(e) => setBioTitle(e.target.value)} />
        <label>Descrição</label>
        <input value={bioDesc} onChange={(e) => setBioDesc(e.target.value)} />
        <button className="btn" onClick={saveOthers}>Salvar preferências</button>
      </div>
      <div className="card">
        <h2>Robô automático (agendador externo)</h2>
        <p style={{ color: "var(--muted)" }}>
          O robô publica os posts vencidos a cada 5 minutos. Como o agendador da Vercel no plano
          gratuito (Hobby) só pode rodar 1 vez por dia, o disparo principal é feito por um
          agendador externo gratuito (cron-job.org) chamando a URL abaixo. Sem esse cadastro,
          o robô só roda pelo botão “Rodar robô agora” ou 1 vez por dia pela Vercel.
        </p>
        {!cronSecretSet && (
          <div className="alert erro">
            O CRON_SECRET ainda não está definido nas variáveis de ambiente da Vercel. Defina
            CRON_SECRET (um texto longo e aleatório) e faça um novo deploy para ativar o robô.
          </div>
        )}
        <label>URL que o agendador deve chamar (com o seu segredo)</label>
        <input readOnly value={showCronSecret ? cronFullUrl : cronMaskedUrl} />
        <button className="btn sec" onClick={() => setShowCronSecret(!showCronSecret)}>
          {showCronSecret ? "Ocultar" : "Mostrar"}
        </button>{" "}
        <button className="btn" disabled={!cronSecretSet} onClick={copyCronUrl}>Copiar URL completa</button>{" "}
        {copyMsg && <span>{copyMsg}</span>}
        <h3 style={{ marginTop: 18 }}>Como cadastrar (grátis, uns 3 minutos)</h3>
        <ol style={{ color: "var(--muted)", paddingLeft: 20, lineHeight: 1.7 }}>
          <li>Crie uma conta grátis em <b>cron-job.org</b> e entre no painel.</li>
          <li>Clique em <b>Create cronjob</b> (criar tarefa).</li>
          <li>No campo da URL, cole a <b>URL completa</b> copiada acima (ela já vai com o seu segredo).</li>
          <li>Método: <b>GET</b>. Intervalo: <b>a cada 5 minutos</b> (every 5 minutes).</li>
          <li>Salve e clique em <b>Run now</b> (executar agora) para testar: o robô roda na hora e o resultado aparece aqui em “Última execução” ao recarregar a página.</li>
        </ol>
        <p style={{ color: "var(--muted)" }}>
          Não compartilhe essa URL: quem tiver o link consegue disparar o robô (mas não entra no painel nem vê suas contas).
        </p>
        <h3 style={{ marginTop: 18 }}>Última execução do robô</h3>
        {lastRun ? (
          <p style={{ color: "var(--muted)" }}>
            {new Date(lastRun.at).toLocaleString("pt-BR")} — publicados: {lastRun.published},
            falhas: {lastRun.failed}, 1ºs comentários: {lastRun.comments},
            2ºs comentários: {lastRun.secondComments}, repetições agendadas: {lastRun.repeats}.
          </p>
        ) : (
          <p style={{ color: "var(--muted)" }}>O robô ainda não executou nenhuma vez.</p>
        )}
      </div>
      <div className="card">
        <h2>Banco de dados</h2>
        <p style={{ color: "var(--muted)" }}>Depois de conectar o banco (DATABASE_URL), clique uma vez para criar as tabelas.</p>
        <button className="btn sec" onClick={setup}>Criar/verificar tabelas</button>{" "}
        {setupMsg && <span>{setupMsg}</span>}
      </div>
      </>}
    </div>
  );
}
