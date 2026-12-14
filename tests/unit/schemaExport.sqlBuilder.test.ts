import { describe, expect, it } from "vitest";
import type { SchemaSnapshot } from "../../src/modules/schemaExport/schemaExport.repository.ts";
import {
  buildSchemaSql,
  quoteIdentifier,
  summarizeSchema,
} from "../../src/modules/schemaExport/schemaExport.sqlBuilder.ts";

function makeSnapshot(overrides: Partial<SchemaSnapshot> = {}): SchemaSnapshot {
  return {
    enums: [
      { type_name: "status_enum", label: "aberto" },
      { type_name: "status_enum", label: "em análise d'água" },
      { type_name: "usage_enum", label: 'citação "especial"' },
    ],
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
      {
        sequence_name: "standalone_seq",
        data_type: "bigint",
        start_value: "100",
        increment_by: "5",
        min_value: "10",
        max_value: "9999",
        cache_size: "10",
        is_cycling: true,
        owner_table: null,
        owner_column: null,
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
      {
        table_name: "requests",
        column_name: "title",
        data_type: "character varying(100)",
        is_not_null: true,
        identity_kind: "",
        generated_kind: "",
        default_expression: null,
      },
      {
        table_name: "requests",
        column_name: "created_at",
        data_type: "timestamp with time zone",
        is_not_null: true,
        identity_kind: "",
        generated_kind: "",
        default_expression: "now()",
      },
      {
        table_name: "audit",
        column_name: "audit_id",
        data_type: "bigint",
        is_not_null: true,
        identity_kind: "d",
        generated_kind: "",
        default_expression: null,
      },
      {
        table_name: "audit",
        column_name: "slug",
        data_type: "text",
        is_not_null: false,
        identity_kind: "",
        generated_kind: "s",
        default_expression: "lower((title)::text)",
      },
    ],
    constraints: [
      {
        table_name: "requests",
        constraint_name: "requests_pkey",
        constraint_type: "p",
        definition: "PRIMARY KEY (id)",
      },
      {
        table_name: "requests",
        constraint_name: "requests_title_check",
        constraint_type: "c",
        definition: "CHECK ((length((title)::text) > 0))",
      },
    ],
    foreignKeys: [
      {
        table_name: "requests",
        constraint_name: "requests_audit_fk",
        constraint_type: "f",
        definition: "FOREIGN KEY (audit_id) REFERENCES audit(audit_id)",
      },
    ],
    indexes: [
      {
        table_name: "requests",
        index_name: "idx_requests_title",
        definition: "CREATE INDEX idx_requests_title ON public.requests USING btree (title)",
      },
      {
        table_name: "requests",
        index_name: "idx_requests_title_lower",
        definition:
          "CREATE UNIQUE INDEX idx_requests_title_lower ON public.requests USING btree (lower((title)::text)) WHERE (title IS NOT NULL)",
      },
    ],
    views: [
      {
        view_name: "v_dependent",
        definition: " SELECT v_base.id\n   FROM v_base;",
      },
      {
        view_name: "v_base",
        definition: " SELECT requests.id\n   FROM requests;",
      },
    ],
    viewDependencies: [{ view_name: "v_dependent", depends_on: "v_base" }],
    ...overrides,
  };
}

function positionOf(sql: string, fragment: string): number {
  const position = sql.indexOf(fragment);
  expect(position, `fragmento ausente: ${fragment}`).toBeGreaterThanOrEqual(0);
  return position;
}

describe("schemaExport.sqlBuilder", () => {
  it("resume as contagens do snapshot", () => {
    expect(summarizeSchema(makeSnapshot())).toEqual({
      enums: 2,
      sequences: 2,
      tables: 2,
      columns: 5,
      constraints: 2,
      foreignKeys: 1,
      indexes: 2,
      views: 2,
    });
  });

  it("escapa identificadores E labels de enum", () => {
    expect(quoteIdentifier('weird"name')).toBe('"weird""name"');

    const sql = buildSchemaSql(makeSnapshot());

    expect(sql).toContain(`'em análise d''água'`);
    expect(sql).toContain(`'citação "especial"'`);
  });

  it("ordena as seções para permitir restore: tipos, sequências, tabelas, restrições, índices e views", () => {
    const sql = buildSchemaSql(makeSnapshot());

    const positions = [
      positionOf(sql, "CREATE TYPE"),
      positionOf(sql, "CREATE SEQUENCE"),
      positionOf(sql, "CREATE TABLE"),
      positionOf(sql, "ALTER SEQUENCE"),
      positionOf(sql, "ADD CONSTRAINT"),
      positionOf(sql, "FOREIGN KEY"),
      positionOf(sql, "CREATE INDEX"),
      positionOf(sql, "CREATE VIEW"),
    ];

    expect(positions).toEqual([...positions].sort((left, right) => left - right));
  });

  it("cria a sequência antes da tabela e só então a vincula à coluna", () => {
    const sql = buildSchemaSql(makeSnapshot());

    expect(sql).toContain(
      'CREATE SEQUENCE "public"."requests_id_seq"\n    AS integer\n    START WITH 1',
    );
    expect(sql).toContain(
      'ALTER SEQUENCE "public"."requests_id_seq" OWNED BY "public"."requests"."id";',
    );
    expect(sql).toContain("NO CYCLE;");
    expect(sql).toContain("CYCLE;");
  });

  it("representa defaults, identidade e coluna gerada na definição da tabela", () => {
    const sql = buildSchemaSql(makeSnapshot());

    expect(sql).toContain(`"id" integer DEFAULT nextval('requests_id_seq'::regclass) NOT NULL`);
    expect(sql).toContain(`"created_at" timestamp with time zone DEFAULT now() NOT NULL`);
    expect(sql).toContain(`"audit_id" bigint GENERATED BY DEFAULT AS IDENTITY NOT NULL`);
    expect(sql).toContain(`"slug" text GENERATED ALWAYS AS (lower((title)::text)) STORED`);
  });

  it("adiciona chaves estrangeiras depois de todas as tabelas", () => {
    const sql = buildSchemaSql(makeSnapshot());

    expect(positionOf(sql, "CREATE TABLE")).toBeLessThan(
      positionOf(sql, "FOREIGN KEY (audit_id) REFERENCES audit(audit_id)"),
    );
    expect(sql).toContain(
      'ALTER TABLE ONLY "public"."requests"\n    ADD CONSTRAINT "requests_audit_fk" FOREIGN KEY (audit_id) REFERENCES audit(audit_id);',
    );
  });

  it("recria índices exatamente com a definição do catálogo, sem duplicar ponto e vírgula", () => {
    const sql = buildSchemaSql(makeSnapshot());

    expect(sql).toContain(
      "CREATE INDEX idx_requests_title ON public.requests USING btree (title);",
    );
    expect(sql).toContain(
      "CREATE UNIQUE INDEX idx_requests_title_lower ON public.requests USING btree (lower((title)::text)) WHERE (title IS NOT NULL);",
    );
    expect(sql).not.toContain(";;");
  });

  it("ordena views por dependência", () => {
    const sql = buildSchemaSql(makeSnapshot());

    expect(positionOf(sql, 'CREATE VIEW "public"."v_base"')).toBeLessThan(
      positionOf(sql, 'CREATE VIEW "public"."v_dependent"'),
    );
  });

  it("mantém views em ordem alfabética quando não há dependência e remove o ponto e vírgula do catálogo", () => {
    const sql = buildSchemaSql(
      makeSnapshot({
        views: [
          { view_name: "v_second", definition: " SELECT 2 AS value;" },
          { view_name: "v_first", definition: " SELECT 1 AS value;" },
        ],
        viewDependencies: [],
      }),
    );

    expect(positionOf(sql, 'CREATE VIEW "public"."v_first"')).toBeLessThan(
      positionOf(sql, 'CREATE VIEW "public"."v_second"'),
    );
    expect(sql).toContain('CREATE VIEW "public"."v_first" AS\nSELECT 1 AS value;');
  });

  it("não inclui seção vazia quando o snapshot não tem objetos", () => {
    const sql = buildSchemaSql({
      enums: [],
      sequences: [],
      columns: [],
      constraints: [],
      foreignKeys: [],
      indexes: [],
      views: [],
      viewDependencies: [],
    });

    expect(sql).toContain("-- Schema do banco de dados MAAT");
    expect(sql).not.toContain("CREATE TABLE");
    expect(sql).not.toContain("CREATE VIEW");
  });
});
