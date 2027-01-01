/* The admin has its own chrome; the site's skeletons would look wrong in it. */
export default function Loading() {
  return (
    <div role="status" className="px-6 py-10 font-mono text-xs uppercase tracking-widest text-muted">
      Loading…
    </div>
  );
}
