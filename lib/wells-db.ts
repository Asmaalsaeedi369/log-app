// Reads and writes wells in Supabase. Each well is one row in the "wells"
// table plus one LAS file in the private "las-files" bucket, stored as
// <user id>/<well id>.las. Row level security lets a user reach only their own.

import type { SupabaseClient } from "@supabase/supabase-js";
import { parseLas, type ParsedLas } from "./las";
import { LAS_BUCKET } from "./supabase/config";
import { sanitizeZones, wellFromLas, type Well, type Zone } from "./well";

type Row = {
  id: string;
  name: string;
  file_name: string;
  file_path: string;
  zones: unknown;
};

async function loadOne(supabase: SupabaseClient, row: Row): Promise<Well | null> {
  const { data, error } = await supabase.storage.from(LAS_BUCKET).download(row.file_path);
  if (error || !data) return null;
  try {
    const parsed = parseLas(await data.text(), row.file_name);
    const well = wellFromLas(parsed, row.id, row.file_name);
    return {
      ...well,
      name: row.name,
      zones: sanitizeZones(row.zones, well.zones, well.top, well.base),
    };
  } catch {
    return null; // the stored file can no longer be read
  }
}

// All of the signed-in user's wells, oldest first. "skipped" counts wells
// whose file could not be loaded.
export async function listWells(
  supabase: SupabaseClient,
): Promise<{ wells: Well[]; skipped: number }> {
  const { data, error } = await supabase
    .from("wells")
    .select("id, name, file_name, file_path, zones")
    .order("created_at", { ascending: true });
  if (error) throw new Error("Could not load wells");
  const loaded = await Promise.all((data as Row[]).map((row) => loadOne(supabase, row)));
  const wells = loaded.filter((w): w is Well => w !== null);
  return { wells, skipped: loaded.length - wells.length };
}

// Uploads the LAS file to the user's own folder, then adds the row.
export async function saveWell(
  supabase: SupabaseClient,
  userId: string,
  text: string,
  parsed: ParsedLas,
  fileName: string,
): Promise<Well> {
  const id = crypto.randomUUID();
  const path = `${userId}/${id}.las`;
  const well = wellFromLas(parsed, id, fileName);

  const upload = await supabase.storage
    .from(LAS_BUCKET)
    .upload(path, new Blob([text], { type: "text/plain" }), { contentType: "text/plain" });
  if (upload.error) throw new Error("Could not upload the file");

  const { error } = await supabase.from("wells").insert({
    id,
    user_id: userId,
    name: well.name.slice(0, 120) || "Well",
    file_name: fileName.slice(0, 200),
    file_path: path,
    top_ft: well.top,
    base_ft: well.base,
    zones: well.zones,
  });
  if (error) {
    // Do not leave a file behind without a row.
    await supabase.storage.from(LAS_BUCKET).remove([path]);
    throw new Error("Could not save the well");
  }
  return well;
}

export async function saveZones(supabase: SupabaseClient, wellId: string, zones: Zone[]) {
  const { error } = await supabase.from("wells").update({ zones }).eq("id", wellId);
  if (error) throw new Error("Could not save changes");
}

// Removes the row, then the file.
export async function removeWell(supabase: SupabaseClient, userId: string, wellId: string) {
  const { error } = await supabase.from("wells").delete().eq("id", wellId);
  if (error) throw new Error("Could not delete the well");
  await supabase.storage.from(LAS_BUCKET).remove([`${userId}/${wellId}.las`]);
}

// One well by id, or null if it does not exist or is not the user's.
export async function loadWell(supabase: SupabaseClient, wellId: string): Promise<Well | null> {
  const { data, error } = await supabase
    .from("wells")
    .select("id, name, file_name, file_path, zones")
    .eq("id", wellId)
    .maybeSingle();
  if (error || !data) return null;
  return loadOne(supabase, data as Row);
}
