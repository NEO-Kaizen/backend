import { AppError } from "../../shared/errors/AppError.ts";
import type { ExportPresetConfig } from "./exportPresets.repository.ts";
import * as repository from "./exportPresets.repository.ts";
import type { ExportResourceName } from "./exportPresets.schemas.ts";

export interface ExportPresetDto {
  id: number;
  resource: ExportResourceName;
  name: string;
  config: ExportPresetConfig;
  createdAt: string;
  updatedAt: string;
}

function toDto(row: repository.ExportPresetRow): ExportPresetDto {
  const config = (
    typeof row.config === "string" ? JSON.parse(row.config) : row.config
  ) as ExportPresetConfig;
  const createdAt =
    row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at);
  const updatedAt =
    row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at);
  return {
    id: Number(row.preset_id),
    resource: row.resource,
    name: row.name,
    config: config ?? {},
    createdAt,
    updatedAt,
  };
}

export async function listPresets(
  userId: number,
  resource: ExportResourceName,
): Promise<ExportPresetDto[]> {
  const rows = await repository.listPresetsByUser(userId, resource);
  return rows.map(toDto);
}

export async function createPreset(input: {
  userId: number;
  resource: ExportResourceName;
  name: string;
  config: ExportPresetConfig;
}): Promise<ExportPresetDto> {
  try {
    const row = await repository.createPreset(input);
    return toDto(row);
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code === "23505") {
      throw new AppError("Já existe um preset com esse nome para este recurso.", 409);
    }
    throw error;
  }
}

export async function removePreset(presetId: number, userId: number): Promise<void> {
  const deleted = await repository.deletePreset(presetId, userId);
  if (deleted === 0) {
    throw new AppError("Preset não encontrado.", 404);
  }
}

export async function resolvePresetForUser(
  presetId: number,
  userId: number,
  resource: ExportResourceName,
): Promise<ExportPresetDto> {
  const row = await repository.findPresetById(presetId);
  if (!row || Number(row.user_id) !== userId || row.resource !== resource) {
    throw new AppError("Preset não encontrado.", 404);
  }
  return toDto(row);
}
