/*
  Number formatting, locale-pinned.

  These figures are rendered on the SERVER, so a bare toLocaleString() picks up
  the server's locale — not the visitor's. On a machine set to en-IN that turned
  1280076 into "12,80,076" (lakh grouping), which would then be served to every
  visitor regardless of where they are, and would differ between local dev and
  the deployment. Pinning en-US makes the output deterministic.
*/
export function formatNumber(value: number): string {
  return value.toLocaleString("en-US");
}

/** A post's YYYY-MM-DD date as "3 Jan 2027". Anything else is shown as written. */
export function formatPostDate(iso: string): string {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T00:00:00`) : null;
  return d && !Number.isNaN(d.getTime())
    ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
    : iso;
}
