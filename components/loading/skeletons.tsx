/*
  What a page shows while the next one loads.

  Pages are served from cache almost always, so these are on screen for a
  moment if at all. They are still worth having: without one, a click on a page
  that has to render keeps the old page up with no sign anything happened.
  Shapes only, in the page's own widths, so nothing jumps when it arrives.
*/

function Bar({ className = "" }: { className?: string }) {
  return <div className={`skeleton rounded-[var(--radius)] bg-elevated ${className}`} />;
}

function Frame({ width, children }: { width: string; children: React.ReactNode }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading…</span>
      <div className="border-b border-hairline">
        <div className={`mx-auto flex ${width} items-center justify-between px-6 py-4`}>
          <Bar className="h-4 w-28" />
          <Bar className="h-4 w-16" />
        </div>
      </div>
      <main className={`mx-auto ${width} px-6 py-12 md:py-16`}>{children}</main>
    </div>
  );
}

/** One post, or any entry page: a narrow column of text. */
export function ArticleSkeleton() {
  return (
    <Frame width="max-w-3xl">
      <Bar className="h-3 w-32" />
      <Bar className="mt-4 h-10 w-4/5" />
      <Bar className="mt-3 h-4 w-2/3" />
      <Bar className="mt-10 aspect-[2/1] w-full" />
      <div className="mt-10 space-y-3">
        {["w-full", "w-11/12", "w-5/6", "w-full", "w-3/4"].map((w, i) => (
          <Bar key={i} className={`h-4 ${w}`} />
        ))}
      </div>
    </Frame>
  );
}

/** /blog and its tag pages: a heading and a grid of cards. */
export function GridSkeleton() {
  return (
    <Frame width="max-w-6xl">
      <Bar className="h-3 w-24" />
      <Bar className="mt-4 h-10 w-1/2" />
      <div className="mt-8 flex flex-wrap gap-2">
        {Array.from({ length: 6 }, (_, i) => (
          <Bar key={i} className="h-8 w-24" />
        ))}
      </div>
      <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} className="overflow-hidden rounded-[var(--radius)] border border-hairline">
            <Bar className="aspect-[2/1] w-full rounded-none" />
            <div className="space-y-2 p-5">
              <Bar className="h-5 w-4/5" />
              <Bar className="h-3 w-full" />
              <Bar className="h-3 w-2/3" />
            </div>
          </li>
        ))}
      </ul>
    </Frame>
  );
}
