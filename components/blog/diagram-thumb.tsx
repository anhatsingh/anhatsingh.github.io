"use client";

import { useEffect, useRef, useState } from "react";
import { Mermaid } from "@/components/blocks/mermaid";

/*
  A post's first diagram, as its card thumbnail.

  Drawn only once the card is near the screen: mermaid renders in the browser,
  and drawing eighty diagrams on page load would stall the grid for seconds.
  Until then (and for anyone without JavaScript) the card shows a quiet
  placeholder of the same size, so nothing jumps when it arrives.
*/
export function DiagramThumb({ code }: { code: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} aria-hidden="true" className="diagram-thumb absolute inset-0">
      {visible ? (
        <Mermaid code={code} expandable={false} />
      ) : (
        <div className="flex h-full items-center justify-center font-mono text-[10px] uppercase tracking-widest text-muted">
          diagram
        </div>
      )}
    </div>
  );
}
