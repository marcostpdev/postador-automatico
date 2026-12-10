"use client";
import { useEffect, useRef, useState } from "react";

export const EMOJIS = [
  "😀", "😂", "😍", "🥰", "😎", "🤔", "😱",
  "👍", "👏", "🙏", "💪", "🔥", "✨", "🎉",
  "❤️", "💯", "📌", "👉", "👇", "⚠️", "✅",
  "🚀", "💰", "📢", "🎯", "⭐", "😉", "🤩",
];

// Insere `text` na posição do cursor do textarea (ou no fim) e devolve
// o novo valor + a nova posição do cursor.
export function insertAtCursor(
  el: HTMLTextAreaElement | null,
  value: string,
  text: string
): { next: string; cursor: number } {
  if (!el) return { next: value + text, cursor: (value + text).length };
  const start = el.selectionStart ?? value.length;
  const end = el.selectionEnd ?? value.length;
  const next = value.slice(0, start) + text + value.slice(end);
  return { next, cursor: start + text.length };
}

export default function EmojiButton({
  textareaRef, value, onChange, label = "😊 Emoji", className = "btn sec small",
}: {
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (v: string) => void;
  label?: React.ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open ]);

  function pick(emoji: string) {
    const el = textareaRef.current;
    const { next, cursor } = insertAtCursor(el, value, emoji);
    onChange(next);
    setOpen(false);
    requestAnimationFrame(() => {
      if (el) { el.focus(); el.setSelectionRange(cursor, cursor); }
    });
  }

  return (
    <span ref={wrapRef} style={{ position: "relative", display: "inline-block" }}>
      <button type="button" className={className} aria-label="Inserir emoji" onClick={() => setOpen((o) => !o)}>{label}</button>
      {open && (
        <div className="emojipop" style={{ top: "calc(100% + 6px)", left: 0 }}>
          {EMOJIS.map((e) => (
            <button key={e} type="button" onClick={() => pick(e)}>{e}</button>
          ))}
        </div>
      )}
    </span>
  );
}
