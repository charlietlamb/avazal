import { Context, type Effect, type Option } from "effect";
import type { KeyScope } from "../../scopes/scope";
import type { DataKeyId } from "./data-key-id";

export interface DataKeyRow {
  readonly createdAt: Date;
  readonly destroyedAt: Date | null;
  readonly id: string;
  readonly kmsKeyId: string;
  readonly retiredAt: Date | null;
  readonly scope: string;
  readonly sealsReserved: number;
  readonly version: number;
  readonly wrappedKey: Uint8Array | null;
}

export const isCurrentKey = (row: DataKeyRow) =>
  row.retiredAt === null && row.destroyedAt === null;

export interface NewDataKey {
  readonly createdAt: Date;
  readonly id: DataKeyId;
  readonly kmsKeyId: string;
  readonly scope: KeyScope;
  readonly sealsReserved: number;
  readonly wrappedKey: Uint8Array;
}

export interface DataKeyStoreShape {
  readonly byId: (id: DataKeyId) => Effect.Effect<Option.Option<DataKeyRow>>;
  readonly destroyKey: (id: DataKeyId, at: Date) => Effect.Effect<void>;
  readonly destroyScope: (
    scope: KeyScope,
    at: Date
  ) => Effect.Effect<readonly DataKeyId[]>;
  readonly insertCurrent: (key: NewDataKey) => Effect.Effect<boolean>;
  readonly reserveSeals: (
    id: DataKeyId,
    count: number
  ) => Effect.Effect<number>;
  readonly retiredBy: (at: Date) => Effect.Effect<readonly DataKeyRow[]>;
  readonly rotate: (
    scope: KeyScope,
    retiredAt: Date,
    next: NewDataKey
  ) => Effect.Effect<boolean>;
  readonly scopeKeys: (scope: KeyScope) => Effect.Effect<readonly DataKeyRow[]>;
}

export class DataKeyStore extends Context.Tag("@avazal/crypto/DataKeyStore")<
  DataKeyStore,
  DataKeyStoreShape
>() {}
