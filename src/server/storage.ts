import "server-only";

import { createClient } from "@supabase/supabase-js";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/*
 * Worker documents (ID, visa…) are private files.
 *  - Supabase Storage (private bucket) when SUPABASE_SERVICE_ROLE_KEY is set.
 *  - Otherwise the local disk under STORAGE_DIR (default ./.data/uploads), for dev.
 * Files are only ever served through /api/documents/[id] after a permission check.
 */

const BUCKET = process.env.SUPABASE_STORAGE_BUCKET ?? "worker-documents";

function supabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function localRoot(): string {
  return path.resolve(/*turbopackIgnore: true*/ process.env.STORAGE_DIR ?? path.join(/*turbopackIgnore: true*/ process.cwd(), ".data", "uploads"));
}

function localPath(storagePath: string): string {
  const root = localRoot();
  const full = path.resolve(root, storagePath);
  if (!full.startsWith(root + path.sep)) throw new Error("Invalid storage path");
  return full;
}

export function storageBackend(): "supabase" | "local" {
  return supabaseAdmin() ? "supabase" : "local";
}

export async function putFile(storagePath: string, data: Uint8Array, contentType: string): Promise<void> {
  const admin = supabaseAdmin();
  if (admin) {
    const { error } = await admin.storage.from(BUCKET).upload(storagePath, data, { contentType, upsert: false });
    if (error) throw new Error(`Upload failed: ${error.message}`);
    return;
  }
  const full = localPath(storagePath);
  await mkdir(/*turbopackIgnore: true*/ path.dirname(full), { recursive: true });
  await writeFile(/*turbopackIgnore: true*/ full, data);
}

export async function getFile(storagePath: string): Promise<Uint8Array> {
  const admin = supabaseAdmin();
  if (admin) {
    const { data, error } = await admin.storage.from(BUCKET).download(storagePath);
    if (error || !data) throw new Error(`Download failed: ${error?.message ?? "not found"}`);
    return new Uint8Array(await data.arrayBuffer());
  }
  return new Uint8Array(await readFile(/*turbopackIgnore: true*/ localPath(storagePath)));
}

export async function deleteFile(storagePath: string): Promise<void> {
  const admin = supabaseAdmin();
  if (admin) {
    await admin.storage.from(BUCKET).remove([storagePath]);
    return;
  }
  await rm(/*turbopackIgnore: true*/ localPath(storagePath), { force: true });
}
