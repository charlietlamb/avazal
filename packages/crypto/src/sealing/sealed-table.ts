import { matchesQuery, type SearchQuery } from "@avazal/schema/search/query";
import { normalise } from "@avazal/schema/search/text";
import {
  getTableColumns,
  getTableName,
  type SQL,
  type Table,
} from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { Schema, SchemaAST } from "effect";
import type { KeyScope } from "../scopes/scope";

export type Columns<T extends Table> = keyof T["_"]["columns"] & string;

export type Row = Readonly<Record<string, unknown>>;

export type CellSchemas = Readonly<Record<string, Schema.Schema.AnyNoContext>>;

export type CellValues<C extends CellSchemas> = {
  readonly [K in keyof C]: Schema.Schema.Type<C[K]>;
};

export interface SearchSpec<C extends CellSchemas> {
  readonly from: readonly (keyof C & string)[];
  tags?(cells: CellValues<C>): readonly string[];
  text(cells: CellValues<C>): readonly string[];
}

export interface LookupSpec<C extends CellSchemas> {
  readonly from: keyof C & string;
  value(cells: CellValues<C>): string | null;
}

export interface SealedTableSpec<
  T extends Table,
  C extends CellSchemas,
  L extends Columns<T>,
> {
  readonly cells: C;
  readonly lookups?: { readonly [K in L]: LookupSpec<C> };
  readonly readable?: {
    readonly where: (now: number) => SQL;
    readonly canOpen: (row: Row, now: number) => boolean;
  };
  readonly rowId: readonly Columns<T>[];
  readonly scope: readonly [string, (id: string) => KeyScope];
  readonly sealedAs?: string;
  readonly search?: SearchSpec<C>;
}

export interface CellCodec {
  readonly fromBytes: (bytes: Uint8Array) => unknown;
  readonly toBytes: (value: unknown) => Uint8Array;
}

export interface SealedTable<
  T extends Table,
  C extends CellSchemas,
  L extends Columns<T> = Columns<T>,
> extends SealedTableSpec<T, C, L> {
  readonly aad: (cell: string, row: Row) => string;
  readonly codecs: Readonly<Record<string, CellCodec>>;
  matches(
    cells: Partial<CellValues<C>>,
    query: SearchQuery,
    tags?: readonly string[]
  ): boolean;
  readonly name: string;
  readonly rowAad: (row: Row) => (cell: string) => string;
  readonly scopeOf: (row: Row) => KeyScope;
  readonly table: T;
}

export type AnySealedTable = SealedTable<PgTable, CellSchemas, string>;

export const columnOf = (table: Table, prop: string): PgColumn => {
  const columns: Readonly<Record<string, PgColumn>> = getTableColumns(table);
  const column = columns[prop];
  if (column === undefined) {
    throw new Error(`${getTableName(table)} has no column ${prop}`);
  }
  return column;
};

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

const isNullLiteral = (ast: SchemaAST.AST) =>
  SchemaAST.isLiteral(ast) && ast.literal === null;

const encodesToText = (ast: SchemaAST.AST): boolean =>
  SchemaAST.isUnion(ast)
    ? ast.types.every(
        (member) => isNullLiteral(member) || encodesToText(member)
      )
    : SchemaAST.isStringKeyword(ast) ||
      (SchemaAST.isLiteral(ast) && typeof ast.literal === "string");

const codecOf = (schema: Schema.Schema.AnyNoContext): CellCodec => {
  const encode = Schema.encodeUnknownSync(schema);
  const decode = Schema.decodeUnknownSync(schema);
  return encodesToText(SchemaAST.encodedAST(schema.ast))
    ? {
        toBytes: (value) => encoder.encode(String(encode(value))),
        fromBytes: (bytes) => decode(decoder.decode(bytes)),
      }
    : {
        toBytes: (value) => encoder.encode(JSON.stringify(encode(value))),
        fromBytes: (bytes) => decode(JSON.parse(decoder.decode(bytes))),
      };
};

const idPart = (value: unknown) => {
  if (value === null) {
    return "";
  }
  return value instanceof Uint8Array
    ? Buffer.from(value).toString("hex")
    : String(value);
};

export const sealedTable = <
  T extends Table,
  C extends CellSchemas,
  L extends Columns<T> = never,
>(
  table: T,
  spec: SealedTableSpec<T, C, L>
): SealedTable<T, C, L> => {
  const name = getTableName(table);
  const columns: Readonly<Record<string, { readonly name: string }>> =
    getTableColumns(table);
  const [scopeKey, toScope] = spec.scope;
  const rowIdOf = (row: Row) =>
    spec.rowId.map((column) => idPart(row[column])).join("/");
  const prefixOf = (cell: string) =>
    `${spec.sealedAs ?? name}:${columns[cell]?.name ?? cell}:`;
  const prefixes = new Map(
    Object.keys(spec.cells).map((cell) => [cell, prefixOf(cell)])
  );
  const rowAad = (row: Row) => {
    const rowId = rowIdOf(row);
    return (cell: string) => `${prefixes.get(cell) ?? prefixOf(cell)}${rowId}`;
  };
  return {
    ...spec,
    table,
    name,
    codecs: Object.fromEntries(
      Object.entries(spec.cells).map(([cell, schema]) => [
        cell,
        codecOf(schema),
      ])
    ),
    aad: (cell, row) => rowAad(row)(cell),
    rowAad,
    scopeOf: (row) => toScope(String(row[scopeKey])),
    matches: (cells, query, tags = []) => {
      const search = spec.search;
      if (search === undefined) {
        return false;
      }
      const sources = cells as CellValues<C>;
      const present = search.tags?.(sources) ?? [];
      return (
        matchesQuery(search.text(sources).flatMap(normalise), query) &&
        tags.every((tag) => present.includes(tag))
      );
    },
  };
};
