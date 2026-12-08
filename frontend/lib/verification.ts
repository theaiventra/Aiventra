"use client";
import { supabase } from "./supabase";

/**
 * "Verify your payments": a founder sends proof of revenue, the Aiventra team
 * checks it by hand, and a verified proof turns on "Revenue verified" on their
 * listing (the database does that; see migrations/004_revenue_proofs.sql).
 *
 * The file goes straight to a private Supabase bucket under the founder's own
 * folder. Only they and the Aiventra team can open it; investors see the badge.
 */

export type ProofStatus = "pending" | "verified" | "rejected";

export interface RevenueProof {
  id: string;
  status: ProofStatus;
  fileName: string | null;
  reviewNote: string | null;
  createdAt: string;
  startupId: string | null;
}

const BUCKET = "revenue-proofs";
export const MAX_PROOF_MB = 10;
const MAX_BYTES = MAX_PROOF_MB * 1024 * 1024;

/** Said when the bucket or table is missing, i.e. migration 004 has not run. */
const NOT_SET_UP = "Payment verification isn’t switched on yet. Please try again later.";

type Row = {
  id: string; status: ProofStatus; file_name: string | null; review_note: string | null;
  created_at: string; startup_id: string | null;
};

const fromRow = (r: Row): RevenueProof => ({
  id: r.id, status: r.status, fileName: r.file_name, reviewNote: r.review_note,
  createdAt: r.created_at, startupId: r.startup_id,
});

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
  const { data, error } = await sb.from("revenue_proofs")
    .select("id,status,file_name,review_note,created_at,startup_id")
    .order("created_at", { ascending: false })
    .limit(20);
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

  const { data, error } = await sb.from("revenue_proofs")
    .insert({ startup_id: startupId, file_path: path, file_name: file.name.slice(0, 200), size_bytes: file.size })
    .select("id,status,file_name,review_note,created_at,startup_id")
    .single();
  if (error) throw new Error(friendly(error.message));
  return fromRow(data as Row);
}
