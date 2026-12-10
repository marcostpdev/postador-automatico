// Selo da rede social usado em todo o painel (seletor de páginas, fila,
// lista de páginas): quadrado arredondado azul com o "f" branco oficial.
// O pacote de ícones atual não traz o glifo da marca, então ele é um SVG
// inline — um único componente para o desenho ser sempre o mesmo.
export default function FacebookIcon({ size = 28 }: { size?: number }) {
  const glyph = Math.max(10, Math.round(size * 0.58));
  return (
    <span className="fb-badge" style={{ width: size, height: size }} aria-hidden>
      <svg viewBox="0 0 24 24" width={glyph} height={glyph} fill="#fff" aria-hidden>
        <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
      </svg>
    </span>
  );
}
