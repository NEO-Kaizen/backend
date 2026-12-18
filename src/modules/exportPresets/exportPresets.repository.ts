import db from "../../database/conection.ts";

export type ExportResource = "queue" | "audit_logs";

export interface ExportPresetRow {
  preset_id: number;
  user_id: number;
  resource: ExportResource;
  name: string;
  config: unknown;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface ExportPresetConfig {
  filters?: Record<string, unknown>;
  fields?: string[];
}

export async function listPresetsByUser(
  userId: number,
  resource: ExportResource,
): Promise<ExportPresetRow[]> {
  return db("export_presets")
    .select("preset_id", "user_id", "resource", "name", "config", "created_at", "updated_at")
    .where({ user_id: userId, resource })
    .orderBy("name", "asc") as Promise<ExportPresetRow[]>;
}

export async function findPresetById(presetId: number): Promise<ExportPresetRow | undefined> {
  return db("export_presets")
    .select("preset_id", "user_id", "resource", "name", "config", "created_at", "updated_at")
    .where({ preset_id: presetId })
    .first() as Promise<ExportPresetRow | undefined>;
}

export async function createPreset(input: {
  userId: number;
  resource: ExportResource;
  name: string;
  config: ExportPresetConfig;
}): Promise<ExportPresetRow> {
  const rows = (await db("export_presets")
    .insert({
      user_id: input.userId,
      resource: input.resource,
      name: input.name,
      config: JSON.stringify(input.config),
      created_at: db.fn.now(),
      updated_at: db.fn.now(),
    })
    .returning([
      "preset_id",
      "user_id",
      "resource",
      "name",
      "config",
      "created_at",
      "updated_at",
    ])) as ExportPresetRow[];

  const row = rows[0];
  if (!row) throw new Error("Falha ao criar preset.");
  return row;
}

export async function deletePreset(presetId: number, userId: number): Promise<number> {
  return db("export_presets").where({ preset_id: presetId, user_id: userId }).del();
}
