"use client";
import { useMemo, useState } from "react";

type Page = { id: number; name: string; category?: string; accountId?: number | null; active?: boolean };
type Group = { id: number; name: string; pageIds: number[] };
type Account = { id: number; name?: string; label?: string };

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

  const accountName = (p: Page) => {
    if (p.accountId == null) return null;
    const a = accounts.find((x) => x.id === p.accountId);
    return a ? a.name || a.label || null : null;
  };

  function toggle(id: number) {
    onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  }
  function toggleGroup(g: Group) {
    const ids = g.pageIds || [];
    const allIn = ids.length > 0 && ids.every((id) => value.includes(id));
    onChange(allIn ? value.filter((id) => !ids.includes(id)) : [...new Set([...value, ...ids])]);
  }

  return (
    <div className="pagepicker">
      <button type="button" className="pagepicker-head" onClick={() => setOpen((o) => !o)}>
        <span>{value.length ? `${value.length} página(s) selecionada(s)` : "Selecione as páginas destino..."}</span>
        <span aria-hidden>{open ? "▴" : "▾"}</span>
      </button>
      {open && (
        <div className="pagepicker-body">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar página ou conjunto por nome..."
            style={{ marginBottom: 8 }}
          />
          <div className="row" style={{ marginBottom: 10 }}>
            <button
              type="button" className="btn sec small"
              onClick={() => onChange([...new Set([...value, ...filtered.map((p) => p.id)])])}
            >
              Selecionar Filtradas ({filtered.length})
            </button>
            <button type="button" className="btn sec small" onClick={() => onChange([])}>
              Limpar ({value.length})
            </button>
          </div>
          {filteredGroups.length > 0 && (
            <>
              <label>CONJUNTOS</label>
              {filteredGroups.map((g) => (
                <button key={g.id} type="button" className="pp-group" onClick={() => toggleGroup(g)}>
                  <span>{g.name}</span>
                  <span style={{ color: "var(--muted)" }}>— Em ordem</span>
                </button>
              ))}
            </>
          )}
          {pages.length === 0 && <div className="empty">Nenhuma Página conectada. Vá em Contas Conectadas primeiro.</div>}
          {pages.length > 0 && filtered.length === 0 && <p className="sub" style={{ margin: 0 }}>Nenhuma página encontrada para “{q}”.</p>}
          {filtered.map((p) => {
            const via = accountName(p);
            return (
              <label key={p.id} className="check">
                <input type="checkbox" checked={value.includes(p.id)} onChange={() => toggle(p.id)} />
                <span>{p.name}{via ? <span style={{ color: "var(--muted)" }}> · via {via}</span> : null}</span>
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
