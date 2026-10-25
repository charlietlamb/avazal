import { getTableColumns, getTableName, type Table } from "drizzle-orm";
import { Either, Schema } from "effect";
import { KeyDestroyed, OpenError } from "./errors";
import { openBytes, type ScopeKeys, sealBytes } from "./scope-keys";

export interface SealedCodec<A> {
  open(keys: ScopeKeys, aad: string, sealed: Uint8Array): A;
  seal(keys: ScopeKeys, aad: string, value: A): Uint8Array;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

export type SealedReadError = OpenError | KeyDestroyed;

export const isSealedReadError = (error: unknown): error is SealedReadError =>
  error instanceof OpenError || error instanceof KeyDestroyed;

const asSealedReadError = (error: unknown): SealedReadError =>
  isSealedReadError(error)
    ? error
    : new OpenError({ reason: "sealed value could not be opened" });

export const cellAad = (table: string, column: string, rowId: string) =>
  `${table}:${column}:${rowId}`;

export const sealedText: SealedCodec<string> = {
  seal: (keys, aad, value) => sealBytes(keys, aad, encoder.encode(value)),
  open: (keys, aad, sealed) => decoder.decode(openBytes(keys, aad, sealed)),
};

export const sealedJson = <A, I>(
  schema: Schema.Schema<A, I>
): SealedCodec<A> => {
  const encode = Schema.encodeSync(schema);
  const decode = Schema.decodeUnknownSync(schema);
  return {
    seal: (keys, aad, value) =>
      sealedText.seal(keys, aad, JSON.stringify(encode(value))),
    open: (keys, aad, sealed) =>
      decode(JSON.parse(sealedText.open(keys, aad, sealed))),
  };
};

export const sealedBytes: SealedCodec<Uint8Array> = {
  seal: sealBytes,
  open: openBytes,
};

export interface NullableCodec<A> {
  readonly nullable: true;
  open(keys: ScopeKeys, aad: string, sealed: Uint8Array | null): A | null;
  seal(keys: ScopeKeys, aad: string, value: A | null): Uint8Array | null;
}

export const nullable = <A>(codec: SealedCodec<A>): NullableCodec<A> => ({
  nullable: true,
  seal: (keys, aad, value) =>
    value === null ? null : codec.seal(keys, aad, value),
  open: (keys, aad, sealed) =>
    sealed === null ? null : codec.open(keys, aad, sealed),
});

type AnyCodec = SealedCodec<unknown> | NullableCodec<unknown>;

type PlainOf<C> = C extends { readonly nullable: true }
  ? C extends NullableCodec<infer A>
    ? A | null
    : never
  : C extends SealedCodec<infer A>
    ? A
    : never;

type StoredOf<C> = C extends { readonly nullable: true }
  ? Uint8Array | null
  : Uint8Array;

export type PlainCells<C extends Record<string, AnyCodec>> = {
  readonly [K in keyof C]: PlainOf<C[K]>;
};

export type SealedCells<C extends Record<string, AnyCodec>> = {
  readonly [K in keyof C]: StoredOf<C[K]>;
};

export interface SealedRow<C extends Record<string, AnyCodec>> {
  readonly aad: (column: keyof C & string, rowId: string) => string;
  readonly open: (
    keys: ScopeKeys,
    rowId: string,
    stored: SealedCells<C>
  ) => PlainCells<C>;
  readonly openSome: <K extends keyof C>(
    keys: ScopeKeys,
    rowId: string,
    stored: Pick<SealedCells<C>, K>
  ) => Pick<PlainCells<C>, K>;
  readonly seal: (
    keys: ScopeKeys,
    rowId: string,
    plain: PlainCells<C>
  ) => SealedCells<C>;
  readonly sealSome: (
    keys: ScopeKeys,
    rowId: string,
    plain: Partial<PlainCells<C>>
  ) => Partial<SealedCells<C>>;
  readonly tryOpen: (
    keys: ScopeKeys,
    rowId: string,
    stored: SealedCells<C>
  ) => Either.Either<PlainCells<C>, SealedReadError>;
}

export const sealedRow = <
  T extends Table,
  C extends Partial<Record<keyof T["_"]["columns"] & string, AnyCodec>> &
    Record<string, AnyCodec>,
>(
  table: T,
  codecs: C
): SealedRow<C> => {
  const tableName = getTableName(table);
  const columns: Record<string, { readonly name: string }> =
    getTableColumns(table);
  const columnNames = new Map(
    Object.keys(codecs).map((column) => {
      const definition = columns[column];
      if (definition === undefined) {
        throw new Error(`${tableName} has no column ${column}`);
      }
      return [column, definition.name];
    })
  );
  const aad = (column: string, rowId: string) =>
    cellAad(tableName, columnNames.get(column) ?? column, rowId);
  const transform = (
    plain: Partial<Record<string, unknown>>,
    run: (codec: AnyCodec, column: string, value: unknown) => unknown
  ) =>
    Object.fromEntries(
      Object.entries(plain)
        .filter(([column]) => column in codecs)
        .map(([column, value]) => [
          column,
          run(codecs[column as keyof C] as AnyCodec, column, value),
        ])
    );
  const sealCell =
    (keys: ScopeKeys, rowId: string) =>
    (codec: AnyCodec, column: string, value: unknown) =>
      (codec as SealedCodec<unknown>).seal(keys, aad(column, rowId), value);
  const openCell =
    (keys: ScopeKeys, rowId: string) =>
    (codec: AnyCodec, column: string, value: unknown) =>
      (codec as SealedCodec<unknown>).open(
        keys,
        aad(column, rowId),
        value as Uint8Array
      );
  return {
    aad,
    seal: (keys, rowId, plain) =>
      transform(plain, sealCell(keys, rowId)) as SealedCells<C>,
    sealSome: (keys, rowId, plain) =>
      transform(plain, sealCell(keys, rowId)) as Partial<SealedCells<C>>,
    open: (keys, rowId, stored) =>
      transform(stored, openCell(keys, rowId)) as PlainCells<C>,
    tryOpen: (keys, rowId, stored) =>
      Either.try({
        try: () => transform(stored, openCell(keys, rowId)) as PlainCells<C>,
        catch: asSealedReadError,
      }),
    openSome: <K extends keyof C>(
      keys: ScopeKeys,
      rowId: string,
      stored: Pick<SealedCells<C>, K>
    ) => transform(stored, openCell(keys, rowId)) as Pick<PlainCells<C>, K>,
  };
};
