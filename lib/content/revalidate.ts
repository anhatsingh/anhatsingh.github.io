import { revalidatePath, revalidateTag } from "next/cache";
import { CONTENT_TAG } from "./index";

/*
  After anything is saved in the admin: drop the cached content and every
  cached page, so the next request renders from what was just written.

  expire: 0 rather than "max": the next visitor waits for fresh data instead of
  being served the old page once more, which matters when the person who just
  pressed save is the next visitor.
*/
export function invalidateContent() {
  revalidateTag(CONTENT_TAG, { expire: 0 });
  revalidatePath("/", "layout");
}
