"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/api";

const TZ_OPTIONS: [string, string][] = [
  ["Brasília (padrão)", "America/Sao_Paulo"],
  ["Manaus", "America/Manaus"],
  ["Portugal (Lisboa)", "Europe/Lisbon"],
  ["Londres", "Europe/London"],
  ["Espanha (Madrid)", "Europe/Madrid"],
  ["Nova York", "America/New_York"],
  ["Los Angeles", "America/Los_Angeles"],
  ["Argentina", "America/Argentina/Buenos_Aires"],
  ["Colômbia", "America/Bogota"],
  ["México", "America/Mexico_City"],
];
const DAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const emptySlots = (): Record<string, string[]> => ({ "0": [], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] });

export default function GradesModal({ page, onClose }: { page: any; onClose: () => void }) {
  const [grids, setGrids] = useState<any[]>([]);
  const [form, setForm] = useState<null | { id?: number; name: string; timezone: string; slots: Record<string, string[]> }>(null);
  const [quick, setQuick] = useState("09:00");
  const [dayInputs, setDayInputs] = useState<string[]>(Array(7).fill("09:00"));
  const [msg, setMsg] = useState("");

  async function load() {
    const d = await api(`/api/grids?pageId=${page.id}`);
    setGrids(d.grids || []);
  }
  useEffect(() => { load(); }, []);

  function openNew() { setForm({ name: "", timezone: "America/Sao_Paulo", slots: emptySlots() }); }
  function openEdit(g: any) {
    const slots = emptySlots();
    for (const k of Object.keys(slots)) slots[k] = [...((g.slots || {})[k] || [])];
    setForm({ id: g.id, name: g.name, timezone: g.timezone || "America/Sao_Paulo", slots });
  }
  function addToDay(day: number, time: string) {
    if (!form || !time) return;
    setForm(f => {
      if (!f) return f;
      const slots = { ...f.slots };
      const k = String(day);
      slots[k] = Array.from(new Set([...(slots[k] || []), time])).sort();
      return { ...f, slots };
    });
  }
  function removeTime(day: number, time: string) {
    setForm(f => {
      if (!f) return f;
      const slots = { ...f.slots };
      const k = String(day);
      slots[k] = (slots[k] || []).filter(t => t !== time);
      return { ...f, slots };
    });
  }
  function addToAll() { for (let d = 0; d < 7; d++) addToDay(d, quick); }

  async function save() {
    if (!form) return;
    const payload: any = form.id
      ? { id: form.id, name: form.name, timezone: form.timezone, slots: form.slots }
      : { pageId: page.id, name: form.name || "Nova grade", timezone: form.timezone, slots: form.slots };
    const r = await api("/api/grids", { method: "POST", body: JSON.stringify(payload) });
    if (r.ok) { setForm(null); load(); } else setMsg(r.error || "Erro ao salvar a grade.");
  }
  async function del(id: number) {
    if (!confirm("Apagar esta grade?")) return;
    await api("/api/grids", { method: "POST", body: JSON.stringify({ deleteId: id }) });
    load();
  }

  const total = form ? Object.values(form.slots).reduce((s, a) => s + a.length, 0) : 0;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" style={{ maxWidth: 680 }} onClick={e => e.stopPropagation()}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2 style={{ margin: 0 }}>Grades de Horários — {page.name}</h2>
          <button className="btn sec small" onClick={onClose}>Fechar</button>
        </div>
        {msg && <div className="alert erro" style={{ marginTop: 10 }}>{msg}</div>}
        {!form ? <>
          <div style={{ marginTop: 14 }}>
            {grids.length === 0 && <div className="empty">Nenhuma grade criada para esta página.</div>}
            {grids.map(g => {
              const tot = Object.values(g.slots || {}).reduce((s: number, a: any) => s + (Array.isArray(a) ? a.length : 0), 0);
              return (
                <div key={g.id} className="row" style={{ justifyContent: "space-between", borderBottom: "1px solid var(--border)", padding: "10px 0" }}>
                  <button className="btn sec small" onClick={() => openEdit(g)} style={{ textAlign: "left" }}>
                    <strong>{g.name}</strong> · {g.timezone} · {tot} horário(s)
                  </button>
                  <button className="btn small danger" onClick={() => del(g.id)}>Apagar</button>
                </div>
              );
            })}
          </div>
          <button className="btn" style={{ marginTop: 14 }} onClick={openNew}>+ Nova Grade</button>
        </> : <>
          <label>Nome:</label>
          <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Ex: Grade de Reels" />
          <label>Fuso Horário:</label>
          <select value={form.timezone} onChange={e => setForm({ ...form, timezone: e.target.value })}>
            {TZ_OPTIONS.map(([label, v]) => <option key={v} value={v}>{label}</option>)}
          </select>
          <label>Adição Rápida:</label>
          <div className="row">
            <input type="time" value={quick} onChange={e => setQuick(e.target.value)} style={{ width: "auto", margin: 0 }} />
            <button className="btn sec small" onClick={addToAll}>Adicionar a Todos</button>
          </div>
          {DAYS.map((dayName, day) => (
            <div key={day} className="grade-dia">
              <strong>{dayName}</strong>
              <div className="row" style={{ marginTop: 6 }}>
                <input type="time" value={dayInputs[day]} onChange={e => setDayInputs(ds => ds.map((v, i) => i === day ? e.target.value : v))} style={{ width: "auto", margin: 0 }} />
                <button className="btn sec small" onClick={() => addToDay(day, dayInputs[day])}>+</button>
                {(form.slots[String(day)] || []).map(t => (
                  <span key={t} className="chip">{t}<button type="button" onClick={() => removeTime(day, t)} aria-label={`Remover ${t}`}>×</button></span>
                ))}
              </div>
            </div>
          ))}
          <div className="row" style={{ marginTop: 14, justifyContent: "space-between" }}>
            <span>{total} horário(s)</span>
            <span className="row">
              <button className="btn sec" onClick={() => setForm(null)}>Cancelar</button>
              <button className="btn" onClick={save}>{form.id ? "Salvar Grade" : "Criar Grade"}</button>
            </span>
          </div>
        </>}
      </div>
    </div>
  );
}
