"use client";

import { useEffect, useId, useRef, useState } from "react";

/*
  An ⓘ that explains what a setting does when it's on and when it's off.

  A click-to-open disclosure rather than a hover tooltip: hover doesn't exist
  on a phone, and text someone has to read should stay put while they read it.
  Escape and clicking elsewhere close it.
*/
export function InfoTip({
  label,
  on,
  off,
  note,
}: {
  /** What the button's accessible name says it explains, e.g. "List on /blog". */
  label: string;
  on: string;
  off: string;
  note?: string;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !wrap.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <span ref={wrap} className="relative inline-flex normal-case tracking-normal">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={id}
        aria-label={`What "${label}" does`}
        className={`flex h-4 w-4 items-center justify-center rounded-full border font-sans text-[10px] font-semibold leading-none transition-colors ${
          open ? "border-accent text-accent" : "border-muted text-muted hover:border-accent hover:text-accent"
        }`}
      >
        i
      </button>
      {open && (
        <span
          id={id}
          role="note"
          className="absolute left-0 top-6 z-40 w-72 rounded-[var(--radius)] border border-hairline bg-surface p-3 text-left text-xs leading-relaxed text-text shadow-[0_8px_24px_rgba(0,0,0,0.12)]"
        >
          <span className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
            <span className="pt-px font-mono text-[10px] uppercase tracking-widest text-accent">On</span>
            <span>{on}</span>
            <span className="pt-px font-mono text-[10px] uppercase tracking-widest text-accent">Off</span>
            <span>{off}</span>
          </span>
          {note && <span className="mt-2 block text-muted">{note}</span>}
        </span>
      )}
    </span>
  );
}
