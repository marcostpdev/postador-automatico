"use client";
import { useEffect, useMemo, useState } from "react";
import { Check, Search, Users, X } from "lucide-react";
import { addPagesInOrder, selectionOrder, togglePageSelection } from "@/lib/page-order";

type Page = { id: number; name: string; category?: string; accountId?: number | null; active?: boolean };
type Group = { id: number; name: string; pageIds: number[] };
type Account = { id: number; name?: string; label?: string };

// Quadradinho azul com o "f" do Facebook, como no SocialSuite. O lucide
// atual não traz mais o ícone da marca, então o "f" é um SVG inline
// (contorno clássico do feather icons, preenchido de branco).
function FacebookGlyph() {
  return (
    <span className="pp-fb" aria-hidden>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="#fff" aria-hidden>
        <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
      </svg>
    </span>
  );
}

// Seletor de páginas em MODAL igual ao do SocialSuite: título
// "Selecionar Páginas (selecionadas/total)", busca, links
// Selecionar Filtradas/Limpar, conjuntos em chips e, em cada página
// selecionada, o CÍRCULO ROXO com o número da ordem de postagem — a
// ordem é a dos cliques (ver lib/page-order.ts) e é a ordem real em que
// os posts saem (a API cria/escalona/publica seguindo `value`).
export default function PagePicker({
  pages, groups, accounts, value, onChange,
}: {
  pages: Page[];
  groups: Group[];
  accounts: Account[];
  value: number[];
  onChange: (ids: number[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return pages;
    return pages.filter((p) => p.name.toLowerCase().includes(s));
  }, [pages, q]);
  const filteredGroups = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return groups;
    return groups.filter((g) => g.name.toLowerCase().includes(s));
  }, [groups, q]);

  // Fecha com Esc e trava a rolagem do fundo enquanto o modal está aberto.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open ]);

  const accountName = (p: Page) => {
    if (p.accountId == null) return null;
    const a = accounts.find((x) => x.id === p.accountId);
    return a ? a.name || a.label || null : null;
  };

  function toggleGroup(g: Group) {
    const ids = g.pageIds || [];
    const allIn = ids.length > 0 && ids.every((id) => value.includes(id));
    onChange(allIn ? value.filter((id) => !ids.includes(id)) : addPagesInOrder(value, ids));
  }

  const n = value.length;

  return (
    <div className="pagepicker">
      <button type="button" className="pagepicker-head" onClick={() => setOpen(true)}>
        <span>{n ? `${n} página(s) selecionada(s)` : "Selecione as páginas destino..."}</span>
        <span aria-hidden>▾</span>
      </button>
      {open && (
        <div className="modal-backdrop pp-backdrop" onClick={() => setOpen(false)}>
          <div
            className="modal pp-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Selecionar Páginas"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pp-head">
              <div style={{ minWidth: 0 }}>
                <h2 className="pp-title">Selecionar Páginas ({n}/{pages.length})</h2>
                <p className="pp-sub">Selecione as redes sociais para agendamento</p>
              </div>
              <button type="button" className="pp-close" onClick={() => setOpen(false)} aria-label="Fechar">
                <X size={18} />
              </button>
            </div>

            <div className="pp-search">
              <Search size={16} className="pp-search-icon" aria-hidden />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Buscar página ou conjunto por nome..."
              />
            </div>

            <div className="pp-links">
              <button
                type="button" className="pp-link"
                onClick={() => onChange(addPagesInOrder(value, filtered.map((p) => p.id)))}
              >
                Selecionar Filtradas ({filtered.length})
              </button>
              <button type="button" className="pp-link red" onClick={() => onChange([])}>
                Limpar ({n})
              </button>
            </div>

            <div className="pp-list">
              {filteredGroups.length > 0 && (
                <div className="pp-groups">
                  <div className="pp-groups-label">
                    <Users size={14} aria-hidden /> CONJUNTOS
                  </div>
                  <div className="pp-chips">
                    {filteredGroups.map((g) => {
                      const ids = g.pageIds || [];
                      const inCount = ids.filter((id) => value.includes(id)).length;
                      const allIn = ids.length > 0 && inCount === ids.length;
                      return (
                        <button
                          key={g.id} type="button"
                          className={`pp-chip${allIn ? " on" : ""}`}
                          onClick={() => toggleGroup(g)}
                        >
                          <strong>{g.name}</strong>&nbsp;Em ordem ({inCount})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {pages.length === 0 && <div className="empty">Nenhuma Página conectada. Vá em Contas Conectadas primeiro.</div>}
              {pages.length > 0 && filtered.length === 0 && (
                <p className="sub" style={{ margin: "6px 2px" }}>Nenhuma página encontrada para “{q}”.</p>
              )}
              {filtered.map((p) => {
                const via = accountName(p);
                const order = selectionOrder(value, p.id);
                const checked = order > 0;
                return (
                  <label key={p.id} className="pp-row">
                    <input
                      type="checkbox"
                      className="pp-native-check"
                      checked={checked}
                      onChange={() => onChange(togglePageSelection(value, p.id))}
                    />
                    <span className={`pp-check${checked ? " on" : ""}`} aria-hidden>
                      {checked && <Check size={14} strokeWidth={3.5} />}
                    </span>
                    <FacebookGlyph />
                    <span className="pp-meta">
                      {via && <span className="pp-via">via {via}</span>}
                      <span className="pp-name">{p.name}</span>
                    </span>
                    {checked && <span className="pp-badge" aria-label={`Ordem de postagem: ${order}`}>{order}</span>}
                  </label>
                );
              })}
            </div>

            <div className="pp-foot">
              <button type="button" className="pp-done" onClick={() => setOpen(false)}>
                <Check size={18} strokeWidth={3} aria-hidden />
                Concluir ({n} selecionada{n === 1 ? "" : "s"})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
