"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/*
  A diagram or screenshot, full screen, with zoom and pan.

  A native <dialog> opened with showModal: focus moves into it and back out,
  Esc closes it, and the page behind is inert, none of which has to be
  rebuilt by hand. Zoom with the wheel, the buttons or + and -; drag to pan;
  0 resets. Wide architecture diagrams are the reason this exists: in a
  68-character column their labels are a few pixels tall.
*/
export function Viewer({
  open,
  onClose,
  label,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [scale, setScale] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  const reset = useCallback(() => {
    setScale(1);
    setPos({ x: 0, y: 0 });
  }, []);
  const zoom = useCallback((factor: number) => setScale((s) => Math.min(8, Math.max(0.25, s * factor))), []);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      reset();
      d.showModal();
    } else if (!open && d.open) d.close();
  }, [open, reset]);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      onKeyDown={(e) => {
        if (e.key === "+" || e.key === "=") zoom(1.25);
        else if (e.key === "-") zoom(0.8);
        else if (e.key === "0") reset();
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-dvw max-w-none bg-bg p-0 text-text backdrop:bg-black/70"
    >
      {open && (
        <div className="flex h-full w-full flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-hairline px-4 py-2.5">
            <p className="truncate font-mono text-[11px] uppercase tracking-widest text-muted">{label}</p>
            <div className="flex items-center gap-1">
              {[
                { t: "−", a: "Zoom out", f: () => zoom(0.8) },
                { t: `${Math.round(scale * 100)}%`, a: "Reset zoom", f: reset },
                { t: "+", a: "Zoom in", f: () => zoom(1.25) },
              ].map((b) => (
                <button
                  key={b.a}
                  type="button"
                  aria-label={b.a}
                  onClick={b.f}
                  className="min-w-9 rounded-[var(--radius)] border border-hairline px-2 py-1 font-mono text-xs text-muted hover:text-accent"
                >
                  {b.t}
                </button>
              ))}
              <button
                type="button"
                onClick={onClose}
                className="ml-2 rounded-[var(--radius)] border border-hairline px-2.5 py-1 font-mono text-[11px] uppercase tracking-widest text-muted hover:text-accent"
              >
                Close ✕
              </button>
            </div>
          </div>
          <div
            className="relative flex-1 cursor-grab touch-none overflow-hidden active:cursor-grabbing"
            onWheel={(e) => zoom(e.deltaY < 0 ? 1.1 : 0.9)}
            onPointerDown={(e) => {
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              drag.current = { x: e.clientX, y: e.clientY, px: pos.x, py: pos.y };
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (d) setPos({ x: d.px + e.clientX - d.x, y: d.py + e.clientY - d.y });
            }}
            onPointerUp={() => (drag.current = null)}
            onDoubleClick={() => zoom(1.5)}
          >
            <div
              className="absolute inset-0 flex items-center justify-center p-6"
              style={{ transform: `translate(${pos.x}px, ${pos.y}px) scale(${scale})`, transformOrigin: "center" }}
            >
              {children}
            </div>
          </div>
          <p className="max-w-none border-t border-hairline px-4 py-2 text-center font-mono text-[10px] uppercase tracking-widest text-muted">
            Scroll or + / − to zoom · drag to move · 0 to reset · Esc to close
          </p>
        </div>
      )}
    </dialog>
  );
}

/** A screenshot in a post: the picture itself is the button that opens it full size. */
export function ZoomImage({ src, alt, children }: { src: string; alt: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Open full size: ${alt}`}
        className="block w-full cursor-zoom-in"
      >
        {children}
      </button>
      <Viewer open={open} onClose={() => setOpen(false)} label={alt || "Image"}>
        {/* The original file, not an optimiser size: this is where the detail is wanted. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} draggable={false} className="max-h-full max-w-full select-none object-contain" />
      </Viewer>
    </>
  );
}
