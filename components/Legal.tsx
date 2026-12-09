// Páginas públicas institucionais (privacidade, termos, exclusão de dados),
// exigidas pela Meta para publicar o app. Sem login, tema claro do painel.
export default function Legal({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div style={{ maxWidth: 780, margin: "0 auto", padding: "36px 20px 48px" }}>
      <div style={{ marginBottom: 22 }}>
        <div style={{ fontSize: 20, fontWeight: 800, color: "var(--primary)" }}>Postador Automático</div>
        <div style={{ color: "var(--muted)", fontSize: 13 }}>do Facebook · suas Páginas, suas regras</div>
      </div>
      <h1>{title}</h1>
      <p className="sub">{sub}</p>
      {children}
      <footer style={{ marginTop: 28, borderTop: "1px solid var(--border)", paddingTop: 16, color: "var(--muted)", fontSize: 13 }}>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 8 }}>
          <a href="/privacidade">Política de Privacidade</a>
          <a href="/termos">Termos de Uso</a>
          <a href="/exclusao-de-dados">Exclusão de Dados</a>
        </div>
        <div>Postador Automático · Atualizado em 09/12/2026</div>
      </footer>
    </div>
  );
}
