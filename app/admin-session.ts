"use server";

import { getAdminSession } from "@/lib/supabase/auth";

/*
  Who is signed in, for the admin bar on the public site.

  The layout used to ask this itself, which read the session cookie and so
  made every page on the site render per request: nothing could be cached for
  visitors because one person might be signed in. The bar now asks from the
  browser after the page has loaded. The answer is still verified against
  Supabase and the allow-list here, on the server; the bar only displays it.
  What the chatbot allows is decided in the chat route on its own check.
*/
export async function currentAdminEmail(): Promise<string | null> {
  const session = await getAdminSession();
  return session?.email ?? null;
}
