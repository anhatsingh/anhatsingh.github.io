import { parseBlocks } from "@/lib/content/blocks";
/*
  ADMIN FIELD SCHEMA
  ==================
  Describes every editable table once, and both the forms and the write
  validation are generated from it. Adding a field means one line here, not a
  new form component plus a new validator that can drift from it.

  `table` doubles as the allowlist for mutations — a request naming anything not
  in ADMIN_TABLES is rejected outright, so the table name can come from a URL
  without becoming an injection surface.
*/

export type FieldType =
  | "text"
  | "textarea"
  | "url"
  | "email"
  | "boolean"
  | "number"
  | "list"
  /** Detail-page body. Rendered by <BlockEditor>, posted as one JSON string. */
  | "blocks";

export interface Field {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  help?: string;
  /** Rendered but not editable after creation. Slugs are the chatbot's addresses. */
  lockedAfterCreate?: boolean;
  /**
   * Renders a "Hide" checkbox beside this field. The value is the platform key;
   * checked keys are collected into the `hidden_socials` array rather than each
   * needing its own boolean column.
   */
  hideKey?: string;
  /** Shows an upload button that fills this field with a hosted image URL. */
  upload?: boolean;
  /**
   * Written only when the form says it sent this field (`<name>__sent`). For a
   * column added by a migration that may not have run yet: a form that never
   * shows it can't fail the save, or clear a value, by posting a default.
   */
  whenSent?: boolean;
  /**
   * Renders a "Generate with AI" button that fills this field. `from` names the
   * sibling fields whose current form values are sent as source material — the
   * model rewrites what is on screen, so an unsaved edit is what gets used.
   */
  generate?: { kind: "short-summary"; from: string[] };
  /**
   * An ⓘ beside the label explaining what the field does when on and when
   * off. For toggles whose effect isn't visible from the admin, where a help
   * line alone doesn't say what turning it off costs.
   */
  info?: { on: string; off: string; note?: string };
}

export interface TableSpec {
  table: string;
  /** Route segment and nav label. */
  key: string;
  label: string;
  /** Singleton tables have exactly one row and no list view. */
  singleton?: boolean;
  /** Field used as the row heading in list views. */
  titleField: string;
  /**
   * Column holding this table's date, if it has one. Presence of this enables
   * the "sort by date" control, which renumbers sort_order across every row.
   */
  dateField?: string;
  fields: Field[];
}

const SLUG_FIELD: Field = {
  name: "slug",
  label: "Slug",
  type: "text",
  required: true,
  lockedAfterCreate: true,
  help: "Stable id the chatbot uses to reference this item. Changing it breaks existing highlights.",
};

const ORDER_FIELD: Field = {
  name: "sort_order",
  label: "Sort order",
  type: "number",
  help: "Lower numbers appear first.",
};

const BLOG_LIST_FIELD: Field = {
  name: "show_in_blog_list",
  label: "Show in /blog",
  type: "boolean",
  help: "Off by default. Turn on only if the body reads as an article rather than a CV entry.",
  info: {
    on: "This entry's page is also listed on /blog, between the blog posts, as an article.",
    off: "Not listed on /blog. The page itself still works at its own URL and from its card on the homepage.",
    note: "A page with an empty body is never listed, whatever this says.",
  },
};

const PUBLISHED_FIELD: Field = {
  name: "is_published",
  label: "Live on the site",
  type: "boolean",
  help: "Off keeps it as a draft: saved here, hidden everywhere else.",
};

export const ADMIN_TABLES: TableSpec[] = [
  {
    table: "profile",
    key: "profile",
    label: "Profile",
    singleton: true,
    titleField: "name",
    fields: [
      { name: "name", label: "Name", type: "text", required: true },
      {
        name: "headline",
        label: "Headline",
        type: "text",
        required: true,
        help: "The big serif line in the hero.",
      },
      {
        name: "tagline",
        label: "Tagline",
        type: "text",
        required: true,
        help: "Small mono line above the headline. Also used as your job title in search results.",
      },
      { name: "bio", label: "Bio", type: "textarea", required: true },
      { name: "location", label: "Location", type: "text" },
      { name: "email", label: "Email", type: "email", required: true },
      {
        name: "avatar_url",
        upload: true,
        label: "Photo URL",
        type: "url",
        help: "Shown in About and as the chatbot's avatar. Portrait crops best.",
      },
      {
        name: "resume_url",
        label: "Resume URL",
        type: "url",
        help: "Google Drive share link. Make sure it's set to 'anyone with the link'.",
      },
      { name: "open_to_work", label: "Open to work", type: "boolean" },
      {
        name: "github_username",
        label: "GitHub",
        type: "text",
        hideKey: "github",
        help: "Handle only. Also drives the GitHub stats section.",
      },
      {
        name: "leetcode_username",
        label: "LeetCode",
        type: "text",
        hideKey: "leetcode",
        help: "Handle only. Also drives the LeetCode section.",
      },
      { name: "linkedin_url", label: "LinkedIn", type: "url", hideKey: "linkedin", help: "Full profile URL." },
      { name: "x_url", label: "X", type: "url", hideKey: "x", help: "Full profile URL." },
      { name: "kaggle_url", label: "Kaggle", type: "url", hideKey: "kaggle" },
      { name: "huggingface_url", label: "Hugging Face", type: "url", hideKey: "huggingface" },
      { name: "hashnode_url", label: "Hashnode", type: "url", hideKey: "hashnode" },
      { name: "peerlist_url", label: "Peerlist", type: "url", hideKey: "peerlist" },
      { name: "medium_url", label: "Medium", type: "url", hideKey: "medium" },
      { name: "stackoverflow_url", label: "Stack Overflow", type: "url", hideKey: "stackoverflow" },
      { name: "devto_url", label: "dev.to", type: "url", hideKey: "devto" },
    ],
  },
  {
    table: "experience",
    key: "experience",
    label: "Experience",
    titleField: "role",
    dateField: "start_date",
    fields: [
      SLUG_FIELD,
      { name: "role", label: "Role", type: "text", required: true },
      { name: "company", label: "Company", type: "text", required: true },
      { name: "company_url", label: "Company URL", type: "url" },
      {
        name: "logo_url",
        upload: true,
        label: "Company logo URL",
        type: "url",
        help: "Optional. Square-ish works best. Leave blank for a monogram.",
      },
      { name: "start_date", label: "Start", type: "text", required: true, help: "YYYY-MM" },
      { name: "end_date", label: "End", type: "text", help: "YYYY-MM, or blank for present." },
      { name: "location", label: "Location", type: "text" },
      { name: "summary", label: "Summary", type: "textarea" },
      {
        name: "short_summary",
        label: "Short summary",
        type: "textarea",
        help: "One line, shown on the homepage timeline. Blank falls back to the full summary.",
        generate: { kind: "short-summary", from: ["role", "company", "summary", "highlights"] },
      },
      { name: "highlights", label: "Highlights", type: "list", help: "One per line." },
      { name: "tech", label: "Tech", type: "list", help: "One per line." },
      {
        name: "body",
        label: "Page body",
        type: "blocks",
        help: "Shown on this item's own page. Leave empty and the page shows just the details above.",
      },
      {
        name: "hero_image_url",
        label: "Hero image",
        type: "url",
        upload: true,
        help: "Wide image at the top of the detail page. Optional.",
      },
      BLOG_LIST_FIELD,
      ORDER_FIELD,
      PUBLISHED_FIELD,
    ],
  },
  {
    table: "projects",
    key: "projects",
    label: "Projects",
    titleField: "name",
    dateField: "started",
    fields: [
      SLUG_FIELD,
      { name: "name", label: "Name", type: "text", required: true },
      { name: "summary", label: "One-liner", type: "text" },
      { name: "description", label: "Description", type: "textarea" },
      { name: "tech", label: "Tech", type: "list", help: "One per line." },
      { name: "repo_url", label: "Repo URL", type: "url" },
      { name: "live_url", label: "Live URL", type: "url" },
      { name: "image_url", label: "Image", type: "url", upload: true },
      {
        name: "started",
        label: "Started",
        type: "text",
        help: "YYYY-MM or YYYY. Projects sort newest-first on this.",
      },
      { name: "ended", label: "Ended", type: "text", help: "YYYY-MM, or blank for ongoing." },
      { name: "featured", label: "Featured", type: "boolean" },
      {
        name: "body",
        label: "Page body",
        type: "blocks",
        help: "Shown on this item's own page. Leave empty and the page shows just the details above.",
      },
      {
        name: "hero_image_url",
        label: "Hero image",
        type: "url",
        upload: true,
        help: "Wide image at the top of the detail page. Optional.",
      },
      BLOG_LIST_FIELD,
      ORDER_FIELD,
      PUBLISHED_FIELD,
    ],
  },
  {
    table: "skills",
    key: "skills",
    label: "Skills",
    titleField: "name",
    fields: [
      SLUG_FIELD,
      { name: "name", label: "Name", type: "text", required: true },
      { name: "category", label: "Category", type: "text", help: "Groups the badges." },
      {
        name: "body",
        label: "Page body",
        type: "blocks",
        help: "Shown on this item's own page. Leave empty and the page shows just the details above.",
      },
      {
        name: "hero_image_url",
        label: "Hero image",
        type: "url",
        upload: true,
        help: "Wide image at the top of the detail page. Optional.",
      },
      BLOG_LIST_FIELD,
      ORDER_FIELD,
      PUBLISHED_FIELD,
    ],
  },
  {
    table: "education",
    key: "education",
    label: "Education",
    titleField: "institution",
    dateField: "start_year",
    fields: [
      SLUG_FIELD,
      { name: "institution", label: "Institution", type: "text", required: true },
      { name: "degree", label: "Degree", type: "text", required: true },
      { name: "field", label: "Field", type: "text" },
      { name: "start_year", label: "Start year", type: "text" },
      { name: "end_year", label: "End year", type: "text" },
      { name: "note", label: "Note", type: "textarea" },
      { name: "summary", label: "Summary", type: "textarea", help: "One line, as an experience row has." },
      { name: "highlights", label: "Highlights", type: "list", help: "One per line. Achievements, standing, what it covered." },
      {
        name: "tech",
        label: "Skills",
        type: "list",
        help: "One per line. Shows on a skill's page as where he learned it — it does not count toward how long he has used it.",
      },
      {
        name: "body",
        label: "Page body",
        type: "blocks",
        help: "Unlike other sections, a page exists ONLY when this has something in it. Schooling with nothing to say stays a card on the homepage.",
      },
      {
        name: "hero_image_url",
        label: "Hero image",
        type: "url",
        upload: true,
        help: "Wide image at the top of the detail page. Optional.",
      },
      BLOG_LIST_FIELD,
      {
        name: "logo_url",
        upload: true,
        label: "Institution logo URL",
        type: "url",
        help: "Optional. Square-ish works best. Leave blank for a monogram.",
      },
      ORDER_FIELD,
      PUBLISHED_FIELD,
    ],
  },
  {
    table: "certifications",
    key: "certifications",
    label: "Certifications",
    titleField: "name",
    dateField: "issue_date",
    fields: [
      SLUG_FIELD,
      { name: "name", label: "Name", type: "text", required: true },
      { name: "issuer", label: "Issuer", type: "text", required: true },
      { name: "issue_date", label: "Issued", type: "text" },
      { name: "credential_url", label: "Credential URL", type: "url" },
      {
        name: "logo_url",
        upload: true,
        label: "Issuer logo URL",
        type: "url",
        help: "Optional. Square-ish works best. Leave blank for a monogram.",
      },
      {
        name: "body",
        label: "Page body",
        type: "blocks",
        help: "Shown on this item's own page. Leave empty and the page shows just the details above.",
      },
      {
        name: "hero_image_url",
        label: "Hero image",
        type: "url",
        upload: true,
        help: "Wide image at the top of the detail page. Optional.",
      },
      BLOG_LIST_FIELD,
      ORDER_FIELD,
      PUBLISHED_FIELD,
    ],
  },
  {
    table: "testimonials",
    key: "testimonials",
    label: "Testimonials",
    titleField: "author_name",
    dateField: "received_at",
    fields: [
      SLUG_FIELD,
      { name: "quote", label: "Quote", type: "textarea", required: true },
      { name: "author_name", label: "Author", type: "text", required: true },
      { name: "author_title", label: "Their title", type: "text" },
      { name: "author_company", label: "Their company", type: "text" },
      { name: "author_url", label: "Their profile URL", type: "url" },
      {
        name: "author_image_url",
        label: "Their photo",
        type: "url",
        upload: true,
        help: "Shown beside the quote. Falls back to their initials.",
      },
      {
        name: "received_at",
        label: "Received",
        type: "text",
        help: "YYYY-MM. Places this on the graph in the About section.",
      },
      {
        name: "author_email",
        label: "Their email",
        type: "email",
        help: "Optional. Rendered as a mailto link, so only add it with their agreement.",
      },
      ORDER_FIELD,
      PUBLISHED_FIELD,
    ],
  },
  /*
    Saved resume variants. Generated on /admin/resume; this is for managing
    them afterwards — renaming, re-keywording, deactivating.

    resume_json and embedding are deliberately absent: they are written by the
    generator and hand-editing either would put the row out of step with the
    PDF it describes. coerceRow only writes fields declared here, so leaving
    them out means an edit here can't touch them.
  */
  {
    table: "resumes",
    key: "resumes",
    label: "Resumes",
    titleField: "label",
    fields: [
      SLUG_FIELD,
      { name: "label", label: "Label", type: "text", required: true },
      {
        name: "keywords",
        label: "Keywords",
        type: "list",
        help: "One per line. Matched against what a visitor says they're hiring for.",
      },
      {
        name: "pdf_url",
        label: "PDF URL",
        type: "url",
        required: true,
        help: "Written by the generator. Changing it points this variant at a different file.",
      },
      {
        name: "is_default",
        label: "Fallback",
        type: "boolean",
        help: "Served when nothing matches well enough. Only one row should have this.",
      },
      ORDER_FIELD,
      PUBLISHED_FIELD,
    ],
  },
  {
    /*
      Blog posts are edited in their own screen (components/admin/post-editor),
      not the generic form, but these fields are still what it posts and what
      coerceRow accepts. The route key stays "writing" so existing admin links
      keep working.
    */
    table: "writing",
    key: "writing",
    label: "Blog posts",
    titleField: "title",
    dateField: "published_at",
    fields: [
      SLUG_FIELD,
      { name: "title", label: "Title", type: "text", required: true },
      { name: "summary", label: "Summary", type: "textarea" },
      { name: "image_url", label: "Cover image", type: "url", upload: true },
      {
        name: "external_url",
        label: "External URL",
        type: "url",
        help: "Where the post lives if it's published elsewhere. Leave blank to host it here.",
      },
      {
        name: "published_at",
        label: "Publish date",
        type: "text",
        help: "YYYY-MM-DD. Shown on the post and used to sort /blog.",
      },
      {
        name: "source",
        label: "Site name",
        type: "text",
        help: "Only for a post that lives elsewhere: the site it's on, e.g. Medium.",
      },
      { name: "featured", label: "Featured", type: "boolean", whenSent: true },
      { name: "series", label: "Series", type: "text", whenSent: true },
      { name: "series_order", label: "Part", type: "number", whenSent: true },
      {
        name: "body",
        label: "Page body",
        type: "blocks",
        help: "Shown on this item's own page. Leave empty and the page shows just the details above.",
      },
      {
        name: "hero_image_url",
        label: "Hero image",
        type: "url",
        upload: true,
        help: "Wide image at the top of the detail page. Optional.",
      },
      {
        ...BLOG_LIST_FIELD,
        label: "List on /blog",
        help: "On for posts. Off makes the post unlisted.",
        info: {
          on: "The post appears in the /blog index and in the Writing section of the homepage.",
          off: "Unlisted: not in /blog or on the homepage, but its page still works for anyone with the link.",
          note: "This doesn't hide the post. To take it off the site, set it back to draft.",
        },
      },
      ORDER_FIELD,
      PUBLISHED_FIELD,
    ],
  },
];

export function getTableSpec(key: string): TableSpec | undefined {
  return ADMIN_TABLES.find((t) => t.key === key);
}

/**
 * Coerces raw form values into the shapes Postgres expects, driven by the field
 * types above. Anything not declared as a field is dropped — that's what stops
 * a crafted form post from writing to columns the UI doesn't expose.
 */
export function coerceRow(spec: TableSpec, form: FormData): Record<string, unknown> {
  const row: Record<string, unknown> = {};

  for (const field of spec.fields) {
    if (field.whenSent && !form.has(`${field.name}__sent`)) continue;
    const raw = form.get(field.name);

    switch (field.type) {
      case "boolean":
        row[field.name] = form.get(field.name) === "on";
        break;
      case "number": {
        const n = Number(raw ?? 0);
        row[field.name] = Number.isFinite(n) ? n : 0;
        break;
      }
      case "blocks": {
        // Re-parsed server-side rather than trusted: the client posts whatever
        // JSON its state held, and parseBlocks drops anything that isn't a
        // valid block instead of writing it to the database.
        try {
          row[field.name] = parseBlocks(JSON.parse(String(raw ?? "[]")));
        } catch {
          row[field.name] = [];
        }
        break;
      }
      case "list":
        row[field.name] = String(raw ?? "")
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean);
        break;
      default: {
        // Empty text becomes "", never null.
        //
        // Several columns are `text not null default ''` (tagline, summary,
        // description, category…). Sending null for a blank optional field
        // violated the constraint and the save failed. "" satisfies it and is
        // equally falsy, so every `field ? render() : null` check in the UI
        // behaves identically either way.
        row[field.name] = String(raw ?? "").trim();
      }
    }
  }

  // Hide toggles aren't columns of their own — they collapse into one array,
  // so adding a platform doesn't mean adding a boolean column alongside it.
  const toggles = spec.fields.filter((f) => f.hideKey);
  if (toggles.length) {
    row.hidden_socials = toggles
      .filter((f) => form.get(`hidden__${f.hideKey}`) === "on")
      .map((f) => f.hideKey as string);
  }

  return row;
}
