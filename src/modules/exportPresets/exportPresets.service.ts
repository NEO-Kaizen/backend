import type { PermissionActor } from "../../shared/access/permissionActor.ts";
import type { PermissionKey } from "../../shared/catalog/permissionCatalog.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import type { ExportPresetConfig } from "../../shared/export/exportPolicy.ts";
import type { ExportPresetDto } from "../DTOs/exportPresets/ExportPreset.dto.ts";
import * as repository from "./exportPresets.repository.ts";
import type { ExportResourceName } from "./exportPresets.schemas.ts";

const RESOURCE_PERMISSION: Record<ExportResourceName, PermissionKey> = {
  queue: "queue:export",
  audit_logs: "audit:read",
};

function assertResourcePermission(actor: PermissionActor, resource: ExportResourceName): void {
  const requiredKey = RESOURCE_PERMISSION[resource];
  if (!actor.permissions.some((permission) => permission.key === requiredKey)) {
    throw new AppError(`Acesso restrito à permissão ${requiredKey}`, 403);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parsePresetConfig(raw: unknown): ExportPresetConfig {
  let value: unknown = raw;

  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      return {};
    }
  }

  if (!isRecord(value)) return {};

  const config: ExportPresetConfig = {};
  if (isRecord(value.filters)) {
    config.filters = { ...value.filters };
  }
  if (
    Array.isArray(value.fields) &&
    value.fields.every((field): field is string => typeof field === "string")
  ) {
    config.fields = [...value.fields];
  }
  return config;
}

function toDto(row: repository.ExportPresetRow): ExportPresetDto {
  const createdAt =
    row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at);
  const updatedAt =
    row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at);
  return {
    id: Number(row.preset_id),
    resource: row.resource,
    name: row.name,
    config: parsePresetConfig(row.config),
    createdAt,
    updatedAt,
  };
}

export async function listPresets(
  actor: PermissionActor,
  resource: ExportResourceName,
): Promise<ExportPresetDto[]> {
  assertResourcePermission(actor, resource);
  const rows = await repository.listPresetsByUser(actor.id, resource);
  return rows.map(toDto);
}

export async function createPreset(input: {
  actor: PermissionActor;
  resource: ExportResourceName;
  name: string;
  config: ExportPresetConfig;
}): Promise<ExportPresetDto> {
  assertResourcePermission(input.actor, input.resource);
  try {
    const row = await repository.createPreset({
      userId: input.actor.id,
      resource: input.resource,
      name: input.name,
      config: input.config,
    });
    return toDto(row);
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
    if (code === "23505") {
      throw new AppError("Já existe um preset com esse nome para este recurso.", 409);
    }
    throw error;
  }
}

export async function removePreset(presetId: number, actor: PermissionActor): Promise<void> {
  const existing = await repository.findPresetById(presetId);
  if (!existing || Number(existing.user_id) !== actor.id) {
    throw new AppError("Preset não encontrado.", 404);
  }
  assertResourcePermission(actor, existing.resource);
  const deleted = await repository.deletePreset(presetId, actor.id);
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
