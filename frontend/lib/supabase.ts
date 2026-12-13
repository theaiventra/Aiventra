"use client";
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { authStorageKey, claimGuestPublication } from "./workspace-storage";

/**
 * Accounts and memory across sessions.
 *
 * Only the anon key belongs here. The service_role key bypasses Row Level
 * Security entirely — in a NEXT_PUBLIC_ variable it would ship full database
 * access to every visitor's browser.
 *
 * Both variables are optional on purpose: without them the product still works,
 * it just cannot remember anything, and the dashboard falls back to this
 * browser's local storage.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const authEnabled = Boolean(url && anonKey);

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient | null {
  if (!authEnabled) return null;
  if (!client) {
    client = createClient(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: authStorageKey() },
    });
  }
  return client;
}

/** The access token to send to our own backend, or null when signed out. */
export async function accessToken(): Promise<string | null> {
  const sb = supabase();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session?.access_token ?? null;
}

export async function currentSession(): Promise<Session | null> {
  const sb = supabase();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session;
}

function redirectTo() {
  return `${window.location.origin}/auth/callback`;
}

export async function signInWithGoogle() {
  const sb = supabase();
  if (!sb) throw new Error("Accounts are not set up yet.");
  const { error } = await sb.auth.signInWithOAuth({
    provider: "google", options: { redirectTo: redirectTo() },
  });
  if (error) throw error;
}

export async function signInWithGitHub() {
  const sb = supabase();
  if (!sb) throw new Error("Accounts are not set up yet.");
  const { error } = await sb.auth.signInWithOAuth({
    provider: "github", options: { redirectTo: redirectTo() },
  });
  if (error) throw error;
}

/** No password to forget, store, reset or leak. */
export async function sendMagicLink(email: string) {
  const sb = supabase();
  if (!sb) throw new Error("Accounts are not set up yet.");
  const { error } = await sb.auth.signInWithOtp({
    email, options: { emailRedirectTo: redirectTo() },
  });
  if (error) throw error;
}

export async function signInWithPassword(email: string, password: string) {
  const sb = supabase();
  if (!sb) throw new Error("Accounts are not set up yet.");
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function signUpWithPassword(email: string, password: string) {
  const sb = supabase();
  if (!sb) throw new Error("Accounts are not set up yet.");
  const { error } = await sb.auth.signUp({
    email, password, options: { emailRedirectTo: redirectTo() },
  });
  if (error) throw error;
}

export async function signOut() {
  const sb = supabase();
  if (!sb) return;
  const { error } = await sb.auth.signOut();
  if (error) throw error;
}

/* Where to go after signing in. A page that needs an account (the founder
   profile, the investor area) remembers itself here before sending someone to
   /login; login and the OAuth callback read it back. Same-site paths only, so
   it can never be turned into a redirect to another website. */
const NEXT_KEY = "aiventra:next";

export function rememberNext(path: string) {
  try { sessionStorage.setItem(NEXT_KEY, path); } catch { /* private mode */ }
}

export function takeNext(fallback = "/dashboard"): string {
  try {
    const p = sessionStorage.getItem(NEXT_KEY);
    sessionStorage.removeItem(NEXT_KEY);
    if (p && p.startsWith("/") && !p.startsWith("//") && !p.includes("\\")) {
      const requested = p.match(/^\/report\/([^/?#]+)\?publish=1$/);
      if (requested) claimGuestPublication(decodeURIComponent(requested[1]));
      return p;
    }
  } catch { /* private mode */ }
  return fallback;
}
