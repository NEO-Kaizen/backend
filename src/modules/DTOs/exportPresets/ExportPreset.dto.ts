import type { ExportPresetConfig, ExportResource } from "../../../shared/export/exportPolicy.ts";

export interface ExportPresetDto {
  id: number;
  resource: ExportResource;
  name: string;
  config: ExportPresetConfig;
  createdAt: string;
  updatedAt: string;
}
