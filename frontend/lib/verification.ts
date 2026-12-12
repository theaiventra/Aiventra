"use client";
import { ApiError, request } from "./api";
import { supabase } from "./supabase";

/**
 * "Verify your payments": a founder sends proof of revenue. An AI model reads
 * it first and leaves notes; then the Aiventra team checks it and decides. A
 * verified proof turns on "Revenue verified" on their listing (the database
 * does that; see migrations/004_revenue_proofs.sql and 006_proof_checks.sql).
 *
 * The file goes straight to a private Supabase bucket under the founder's own
 * folder. The founder, the Aiventra team and the AI check can open it;
 * investors see the badge only. The first check never turns the badge on.
 */

export type ProofStatus = "pending" | "verified" | "rejected";

/** What the first check found, in the few words a founder is shown. Never "verified". */
export type AiResult = "passed" | "review" | "no_revenue" | "not_proof" | "unreadable";

export interface RevenueProof {
  id: string;
  status: ProofStatus;
  fileName: string | null;
  reviewNote: string | null;
  createdAt: string;
  startupId: string | null;
  /** null until the first check has run (or when it is switched off). */
  aiResult: AiResult | null;
  aiNote: string | null;
  aiCheckedAt: string | null;
}

const BUCKET = "revenue-proofs";
export const MAX_PROOF_MB = 10;
const MAX_BYTES = MAX_PROOF_MB * 1024 * 1024;

/** Said when the bucket or table is missing, i.e. migration 004 has not run. */
const NOT_SET_UP = "Payment verification isn’t switched on yet. Please try again later.";

type Row = {
  id: string; status: ProofStatus; file_name: string | null; review_note: string | null;
  created_at: string; startup_id: string | null;
  ai_result?: AiResult | null; ai_note?: string | null; ai_checked_at?: string | null;
};

const fromRow = (r: Row): RevenueProof => ({
  id: r.id, status: r.status, fileName: r.file_name, reviewNote: r.review_note,
  createdAt: r.created_at, startupId: r.startup_id,
  aiResult: r.ai_result ?? null, aiNote: r.ai_note ?? null, aiCheckedAt: r.ai_checked_at ?? null,
});

const BASE_COLS = "id,status,file_name,review_note,created_at,startup_id";
/** The ai_ columns arrive with migration 006. */
const AI_COLS = `${BASE_COLS},ai_result,ai_note,ai_checked_at`;

/** True when the database says a column we asked for is not there yet. */
function missingColumn(message: string): boolean {
  const m = message.toLowerCase();
  return m.includes("ai_result") || m.includes("ai_note") || m.includes("ai_checked_at");
}

/**
 * Ask with the ai_ columns; if migration 006 has not been run, ask again
 * without them. A request that names a missing column fails as a whole, so
 * nothing is written twice.
 */
async function withAiColumns<T>(
  run: (cols: string) => PromiseLike<{ data: T | null; error: { message: string } | null }>,
): Promise<{ data: T | null; error: { message: string } | null }> {
  const first = await run(AI_COLS);
  if (first.error && missingColumn(first.error.message)) return run(BASE_COLS);
  return first;
}

function friendly(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("bucket not found") || m.includes("does not exist") || m.includes("schema cache")) return NOT_SET_UP;
  if (m.includes("exceeded") || m.includes("too large")) return `That file is over ${MAX_PROOF_MB} MB. Try a shorter statement.`;
  if (m.includes("mime") || m.includes("invalid_mime")) return "Only PDF files can be sent.";
  return message;
}

/**
 * The founder's most recent proof for this startup (or one that covers all of
 * their startups), or null if they have not sent one.
 */
export async function latestProof(startupId?: string | null): Promise<RevenueProof | null> {
  const sb = supabase();
  if (!sb) return null;
  const { data, error } = await withAiColumns<Row[]>((cols) => sb.from("revenue_proofs")
    .select(cols)
    .order("created_at", { ascending: false })
    .limit(20) as unknown as PromiseLike<{ data: Row[] | null; error: { message: string } | null }>);
  if (error) throw new Error(friendly(error.message));
  const rows = (data ?? []) as Row[];
  const mine = rows.filter((r) => !startupId || !r.startup_id || r.startup_id === startupId);
  // A verified proof wins over a newer pending one: the badge is already on.
  const verified = mine.find((r) => r.status === "verified");
  const pick = verified ?? mine[0];
  return pick ? fromRow(pick) : null;
}

/** Why this file can't be sent, or null when it is fine. Checks the bytes, not just the name. */
export async function checkPdf(file: File): Promise<string | null> {
  if (file.size === 0) return "That file is empty.";
  if (file.size > MAX_BYTES) return `That file is over ${MAX_PROOF_MB} MB. Try a shorter statement.`;
  const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  const magic = String.fromCharCode(...Array.from(head));
  if (magic !== "%PDF-") return "That isn’t a PDF. Export or download the statement as a PDF and try again.";
  return null;
}

/** A safe object name: letters, digits, dot and dash only. */
function safeName(name: string): string {
  const base = name.replace(/\.pdf$/i, "").normalize("NFKD")
    .replace(/[^a-zA-Z0-9.-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
  return `${base || "proof"}.pdf`;
}

/** Upload the PDF to the founder's private folder and record it for review. */
export async function sendProof(file: File, startupId: string | null): Promise<RevenueProof> {
  const sb = supabase();
  if (!sb) throw new Error(NOT_SET_UP);
  const { data: auth } = await sb.auth.getSession();
  const uid = auth.session?.user.id;
  if (!uid) throw new Error("Sign in to send a file.");

  const path = `${uid}/${Date.now()}-${safeName(file.name)}`;
  // Some browsers give a PDF no type; the bucket only accepts application/pdf.
  const body = file.type === "application/pdf" ? file : new Blob([file], { type: "application/pdf" });
  const up = await sb.storage.from(BUCKET).upload(path, body, { contentType: "application/pdf", upsert: false });
  if (up.error) throw new Error(friendly(up.error.message));

  const { data, error } = await withAiColumns<Row>((cols) => sb.from("revenue_proofs")
    .insert({ startup_id: startupId, file_path: path, file_name: file.name.slice(0, 200), size_bytes: file.size })
    .select(cols)
    .single() as unknown as PromiseLike<{ data: Row | null; error: { message: string } | null }>);
  if (error) throw new Error(friendly(error.message));
  return fromRow(data as Row);
}

export interface ProofCheck { result: AiResult | null; note: string; checkedAt: string | null }

/**
 * The first check: the server fetches the file just sent, has an AI model read
 * it, and stores what it found. Takes a minute or two.
 *
 * Returns the result; "busy" while another request is still reading the same
 * file; null when there is nothing to show (the check is switched off, the
 * model is busy, or the daily limit is reached). In every null case the file is
 * still with the team, who check it by hand, so this never throws at the founder.
 */
export async function checkProof(proofId: string): Promise<ProofCheck | "busy" | null> {
  try {
    // consent: the card this is called from says an AI model reads the file.
    const r = await request<ProofCheck>("/api/revenue-proof/check", { proofId, consent: true });
    return r.result ? r : null;
  } catch (e) {
    if (e instanceof ApiError && e.status === 409) return "busy";
    return null;
  }
}

/** Remember, for this browser tab, that the founder sent this proof from the
    card that explains the AI check. A reload can then finish a check that the
    founder walked away from. Older proofs, sent before that text existed, are
    never checked by the AI. */
const CONSENT_KEY = "aiventra.proofCheck";
export function rememberCheck(proofId: string): void {
  try { sessionStorage.setItem(CONSENT_KEY, proofId); } catch { /* private mode */ }
}
export function shouldResumeCheck(proof: RevenueProof | null): boolean {
  if (!proof || proof.status !== "pending" || proof.aiCheckedAt) return false;
  try { return sessionStorage.getItem(CONSENT_KEY) === proof.id; } catch { return false; }
}
