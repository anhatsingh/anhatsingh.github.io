"use client";

import { useState } from "react";

/** Copies a code block's text. Says so for two seconds, then goes back to quiet. */
export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          // No clipboard permission (an insecure origin, an old browser): nothing to do.
        }
      }}
      className="font-mono text-[11px] uppercase tracking-widest text-muted transition-colors hover:text-accent"
    >
      <span aria-live="polite">{copied ? "copied" : "copy"}</span>
    </button>
  );
}
