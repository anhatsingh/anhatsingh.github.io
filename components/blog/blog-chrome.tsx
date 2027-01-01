import Link from "next/link";
import { TalkButton } from "@/components/chat/talk-button";
import { ThemeToggle } from "@/components/theme-toggle";

/* The frame /blog and its tag pages share: backdrop, header, and a wide main column. */
export function BlogChrome({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <>
      <div aria-hidden="true" className="aurora">
        <div className="aurora-orb aurora-orb-a" />
        <div className="aurora-orb aurora-orb-b" />
        <div className="aurora-orb aurora-orb-c" />
      </div>
      <div aria-hidden="true" className="grain" />

      <header className="sticky top-0 z-30 border-b border-hairline bg-bg/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/" className="font-mono text-sm tracking-tight text-text hover:text-accent">
            {name.toLowerCase().replace(/\s+/g, "")}
            <span className="text-accent">.</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/blog" className="font-mono text-xs uppercase tracking-widest text-muted hover:text-accent">
              blog
            </Link>
            <ThemeToggle />
            <TalkButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-12 md:py-16">
        {children}
        <footer className="mt-16 border-t border-hairline pt-8">
          <Link href="/" className="font-mono text-xs uppercase tracking-widest text-accent hover:underline">
            ← back to the site
          </Link>
        </footer>
      </main>
    </>
  );
}
