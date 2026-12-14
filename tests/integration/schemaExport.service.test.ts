import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDbState, resetFakeDb } from "../helpers/fakeDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { createFakeDb } = await import("../helpers/fakeDb.ts");
  return { default: createFakeDb() };
});

vi.mock("../../src/modules/schemaExport/schemaExport.repository.ts", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("../../src/modules/schemaExport/schemaExport.repository.ts")
    >();
  return { ...actual, fetchSchemaSnapshot: vi.fn() };
});

const repository = await import("../../src/modules/schemaExport/schemaExport.repository.ts");
const service = await import("../../src/modules/schemaExport/schemaExport.service.ts");

const snapshot: import("../../src/modules/schemaExport/schemaExport.repository.ts").SchemaSnapshot =
  {
    enums: [{ type_name: "status_enum", label: "aberto" }],
    sequences: [
      {
        sequence_name: "requests_id_seq",
        data_type: "integer",
        start_value: "1",
        increment_by: "1",
        min_value: "1",
        max_value: "2147483647",
        cache_size: "1",
        is_cycling: false,
        owner_table: "requests",
        owner_column: "id",
      },
    ],
    columns: [
      {
        table_name: "requests",
        column_name: "id",
        data_type: "integer",
        is_not_null: true,
        identity_kind: "",
        generated_kind: "",
        default_expression: "nextval('requests_id_seq'::regclass)",
      },
    ],
    constraints: [
      {
        table_name: "requests",
        constraint_name: "requests_pkey",
        constraint_type: "p",
        definition: "PRIMARY KEY (id)",
      },
    ],
    foreignKeys: [
      {
        table_name: "requests",
        constraint_name: "requests_status_fk",
        constraint_type: "f",
        definition: "FOREIGN KEY (status) REFERENCES status(id)",
      },
    ],
    indexes: [
      {
        table_name: "requests",
        index_name: "idx_requests_created_at",
        definition:
          "CREATE INDEX idx_requests_created_at ON public.requests USING btree (created_at)",
      },
    ],
    views: [{ view_name: "v_requests", definition: " SELECT requests.id\n   FROM requests;" }],
    viewDependencies: [],
  };

beforeEach(() => {
  resetFakeDb();
  vi.mocked(repository.fetchSchemaSnapshot).mockReset();
  vi.mocked(repository.fetchSchemaSnapshot).mockResolvedValue(snapshot);
});

describe("schemaExport.service", () => {
  it("registra settings.export_sql na auditoria com contagens e tamanho do arquivo", async () => {
    const result = await service.exportDatabaseSchema({
      userId: 7,
      ipAddress: "10.0.0.1",
    });

    expect(result.content).toContain("CREATE TABLE");
    expect(result.content).toContain("CREATE INDEX");
    expect(result.content).toContain("CREATE VIEW");
    expect(result.filename).toMatch(/^schema-\d{4}-\d{2}-\d{2}\.sql$/);
    expect(result.stats).toMatchObject({ tables: 1, indexes: 1, views: 1 });

    expect(fakeDbState.transactions).toBe(1);
    expect(fakeDbState.commits).toBe(1);
    expect(fakeDbState.auditRows).toHaveLength(1);

    const row = fakeDbState.auditRows[0];
    expect(row).toBeDefined();
    if (!row) throw new Error("auditoria não registrada");
    expect(row).toMatchObject({
      entity_type: "settings",
      entity_id: "settings",
      action_type: "settings.export_sql",
      user_id: 7,
      previous_value: null,
      ip_address: "10.0.0.1",
      change_origin: "admin",
    });

    expect(JSON.parse(String(row.new_value))).toEqual({
      enums: 1,
      sequences: 1,
      tables: 1,
      columns: 1,
      constraints: 1,
      foreignKeys: 1,
      indexes: 1,
      views: 1,
      bytes: Buffer.byteLength(result.content, "utf8"),
    });
  });

  it("não persiste auditoria quando a geração do schema falha", async () => {
    vi.mocked(repository.fetchSchemaSnapshot).mockRejectedValue(new Error("catalog indisponível"));

    await expect(service.exportDatabaseSchema({ userId: 1, ipAddress: undefined })).rejects.toThrow(
      "catalog indisponível",
    );

    expect(fakeDbState.transactions).toBe(1);
    expect(fakeDbState.rollbacks).toBe(1);
    expect(fakeDbState.auditRows).toHaveLength(0);
  });
});
