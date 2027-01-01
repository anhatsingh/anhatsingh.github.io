import type { NextConfig } from "next";

/*
  Series were renamed on 2027-01-01 to one pattern, "Product: angle" — thirty
  names had grown up separately and overlapped ("Inside DV-Auth" next to "One
  sign-in: DV-Auth"). A series page's URL is its slugged name, so every old
  address is sent on to the new one rather than left to 404 wherever it was
  shared.
*/
const RENAMED_SERIES: Array<[string, string]> = [
  ["inside-ventawiz", "ventawiz-how-it-works"],
  ["the-ventawiz-web-app", "ventawiz-the-web-app"],
  ["replacing-ventahub", "ventawiz-replacing-ventahub"],
  ["inside-the-ai-analyst", "ai-analyst-how-it-works"],
  ["the-ai-analyst", "ai-analyst-building-it"],
  ["inside-dv-auth", "dv-auth-how-it-works"],
  ["one-sign-in-dv-auth", "dv-auth-building-it"],
  ["inside-the-hrms", "hrms-how-it-works"],
  ["rebuilding-the-hrms", "hrms-rebuilding-it"],
  ["inside-ventaforum", "ventaforum-how-it-works"],
  ["ventaforum", "ventaforum-building-it"],
  ["inside-dv-learn", "dv-learn-how-it-works"],
  ["dv-learn", "dv-learn-building-it"],
  ["inside-ventahub", "ventahub-how-it-works"],
  ["building-ventahub", "ventahub-building-it"],
  ["shipping-ventahub", "ventahub-building-it"],
  ["amazon-ads-in-ventahub", "ventahub-amazon-ads"],
  ["numbers-you-can-trust", "dom-ventas-getting-the-numbers-right"],
  ["running-it-in-production", "dom-ventas-running-production"],
  ["the-report-library", "dom-ventas-the-report-library"],
  ["inside-refractiv", "refractiv-how-it-works"],
  ["the-real-estate-ai-platform", "refractiv-building-it"],
  ["inside-this-site", "this-site-how-it-works"],
  ["building-this-site", "this-site-building-it"],
  ["the-portfolio-assistant", "this-site-the-ai-assistant"],
  ["before-work", "student-projects"],
];

const nextConfig: NextConfig = {
  async redirects() {
    return RENAMED_SERIES.map(([from, to]) => ({
      source: `/blog/series/${from}`,
      destination: `/blog/series/${to}`,
      permanent: true,
    }));
  },

  experimental: {

    /*
      Server actions cap request bodies at 1MB by default, and image uploads go
      through one. Without this a 2MB file is rejected by the framework before
      lib/storage.ts ever sees it — and the error surfaces as a generic action
      failure rather than the size message we wrote. 3mb leaves headroom for the
      multipart encoding overhead on top of the 2MB file limit.
    */
    serverActions: { bodySizeLimit: "3mb" },
  },

  // Next 16 writes AGENTS.md / CLAUDE.md into the repo root on every `next dev`.
  // Turned off so they aren't recreated after being removed.
  agentRules: false,

  // Writing entries and projects can point at arbitrary cover images (Medium,
  // Unsplash, GitHub avatars). Rather than maintain a hostname allowlist that
  // breaks every time Anhat adds a post, we let next/image optimize any HTTPS
  // source. The URLs are admin-authored, not user-submitted.
  images: {
    remotePatterns: [{ protocol: "https", hostname: "**" }],
  },
};

export default nextConfig;
