import fs from "node:fs/promises";
import path from "node:path";

/**
 * Anexos de demonstração. Os binários vivem no armazenamento privado
 * (`ATTACHMENT_DIR`, default `UPLOAD_DIR/private`) e não são servidos como
 * assets estáticos; o download passa pela rota autorizada.
 */
const ATTACHMENTS = [
  {
    attachment_id: "cc000000-0000-4000-8000-000000000001",
    request_id: 1,
    pending_item_id: "00000000-0000-4000-8000-000000000099",
    file_name: "modelo_conciliacao.xlsx",
    content_type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    size_bytes: 245760,
    uploaded_by: "maria.silva@empresa.com",
    uploaded_at: "2026-07-19 15:30:00",
  },
  {
    attachment_id: "cc000000-0000-4000-8000-000000000002",
    request_id: 1,
    pending_item_id: null,
    file_name: "fluxo_atual.pdf",
    content_type: "application/pdf",
    size_bytes: 412000,
    uploaded_by: "joao.analyst@empresa.com",
    uploaded_at: "2026-07-15 12:45:00",
  },
  {
    attachment_id: "cc000000-0000-4000-8000-000000000003",
    request_id: 6,
    pending_item_id: "00000000-0000-4000-8000-000000000088",
    file_name: "clausulas_ti.docx",
    content_type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    size_bytes: 180224,
    uploaded_by: "rafael.martins@empresa.com",
    uploaded_at: "2026-09-01 10:10:00",
  },
  {
    attachment_id: "cc000000-0000-4000-8000-000000000004",
    request_id: 3,
    pending_item_id: "00000000-0000-4000-8000-000000000085",
    file_name: "base_inadimplencia.xlsx",
    content_type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    size_bytes: 1048576,
    uploaded_by: "ana.santos@empresa.com",
    uploaded_at: "2026-09-06 14:20:00",
  },
  {
    attachment_id: "cc000000-0000-4000-8000-000000000005",
    request_id: 3,
    pending_item_id: null,
    file_name: "anexo_criterios_classificacao.png",
    content_type: "image/png",
    size_bytes: 450000,
    uploaded_by: "ana.santos@empresa.com",
    uploaded_at: "2026-09-06 14:25:00",
  },
  {
    attachment_id: "cc000000-0000-4000-8000-000000000006",
    request_id: 5,
    pending_item_id: null,
    file_name: "metodologia_turnover.pdf",
    content_type: "application/pdf",
    size_bytes: 532480,
    uploaded_by: "juliana.almeida@empresa.com",
    uploaded_at: "2026-08-21 09:30:00",
  },
  {
    attachment_id: "cc000000-0000-4000-8000-000000000007",
    request_id: 2,
    pending_item_id: "00000000-0000-4000-8000-000000000080",
    file_name: "pipeline_semanal.xlsx",
    content_type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    size_bytes: 720896,
    uploaded_by: "carlos.oliveira@empresa.com",
    uploaded_at: "2026-08-27 11:15:00",
  },
  {
    attachment_id: "cc000000-0000-4000-8000-000000000008",
    request_id: 4,
    pending_item_id: "00000000-0000-4000-8000-000000000084",
    file_name: "sla_transportadoras.pdf",
    content_type: "application/pdf",
    size_bytes: 300000,
    uploaded_by: "bruno.ferreira@empresa.com",
    uploaded_at: "2026-09-05 08:50:00",
  },
  {
    attachment_id: "cc000000-0000-4000-8000-000000000009",
    request_id: 11,
    pending_item_id: "00000000-0000-4000-8000-000000000079",
    file_name: "lote_nfe_exemplo.xlsx",
    content_type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    size_bytes: 2097152,
    uploaded_by: "patricia.castro@empresa.com",
    uploaded_at: "2026-09-08 09:20:00",
  },
  {
    attachment_id: "cc000000-0000-4000-8000-000000000010",
    request_id: 7,
    pending_item_id: null,
    file_name: "fluxo_importacao_atual.jpg",
    content_type: "image/jpeg",
    size_bytes: 620000,
    uploaded_by: "fernanda.souza@empresa.com",
    uploaded_at: "2026-08-06 13:40:00",
  },
  {
    attachment_id: "cc000000-0000-4000-8000-000000000011",
    request_id: 9,
    pending_item_id: null,
    file_name: "manual_nfe_integracao.pdf",
    content_type: "application/pdf",
    size_bytes: 524288,
    uploaded_by: "camila.rodrigues@empresa.com",
    uploaded_at: "2026-08-22 15:00:00",
  },
  {
    attachment_id: "cc000000-0000-4000-8000-000000000012",
    request_id: 12,
    pending_item_id: null,
    file_name: "modelo_dashboard_etapas.png",
    content_type: "image/png",
    size_bytes: 780000,
    uploaded_by: "diego.moreira@empresa.com",
    uploaded_at: "2026-09-02 16:30:00",
  },
  {
    attachment_id: "cc000000-0000-4000-8000-000000000013",
    request_id: 15,
    pending_item_id: null,
    file_name: "inventario_pagamentos.xlsx",
    content_type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    size_bytes: 1572864,
    uploaded_by: "vanessa.pinto@empresa.com",
    uploaded_at: "2026-08-09 10:45:00",
  },
  {
    attachment_id: "cc000000-0000-4000-8000-000000000014",
    request_id: 19,
    pending_item_id: null,
    file_name: "contratos_vigencia.docx",
    content_type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    size_bytes: 311296,
    uploaded_by: "fernanda.souza@empresa.com",
    uploaded_at: "2026-08-20 14:15:00",
  },
  {
    attachment_id: "cc000000-0000-4000-8000-000000000015",
    request_id: 18,
    pending_item_id: null,
    file_name: "plano_otimizacao_db.pdf",
    content_type: "application/pdf",
    size_bytes: 396000,
    uploaded_by: "bruno.ferreira@empresa.com",
    uploaded_at: "2026-08-15 09:00:00",
  },
];

function privateRoot() {
  const uploadRoot = path.resolve(process.env.UPLOAD_DIR ?? "uploads");
  return path.resolve(process.env.ATTACHMENT_DIR ?? path.join(uploadRoot, "private"));
}

function storageKey(attachment) {
  return `${attachment.attachment_id}${path.extname(attachment.file_name)}`;
}

function fixtureBytes(attachment) {
  const header = attachment.content_type === "application/pdf" ? "%PDF-1.4\n" : "";
  return `${header}Fixture do seed: ${attachment.file_name}\n`;
}

export async function seed(knex) {
  await knex("attachments")
    .whereIn(
      "attachment_id",
      ATTACHMENTS.map((attachment) => attachment.attachment_id),
    )
    .del();

  await knex("attachments").insert(
    ATTACHMENTS.map((attachment) => ({
      ...attachment,
      file_path: storageKey(attachment),
    })),
  );

  const root = privateRoot();
  await fs.mkdir(root, { recursive: true });

  for (const attachment of ATTACHMENTS) {
    await fs.writeFile(path.join(root, storageKey(attachment)), fixtureBytes(attachment), "utf8");
  }
}
