import { Database } from "@avazal/db/client";
import { dataKey } from "@avazal/db/schema";
import { asc } from "drizzle-orm";
import { Clock, Effect, Either } from "effect";
import { KeyDestroyed } from "../errors";
import { DataKeyId } from "../keys/data-keys/data-key-id";
import { Keyring } from "../keys/keyring";
import { type KeyScope, parseKeyScope } from "../scopes/scope";
import { openBytes, type ScopeKeys } from "../scopes/scope-keys";
import {
  holdsScope,
  type SealedRegistry,
  scopeIdOf,
} from "../sealing/sealed-registry";
import type { AnySealedTable } from "../sealing/sealed-table";
import { sampleRows } from "./table-reseal";

export interface TableDrill {
  readonly destroyed: number;
  readonly failed: number;
  readonly opened: number;
}

export interface DrillReport {
  readonly failures: readonly string[];
  readonly keysUnwrapped: number;
  readonly scopes: number;
  readonly scopesDestroyed: number;
  readonly tables: Readonly<Record<string, TableDrill>>;
}

type Row = Record<string, unknown>;

const NO_VALUES: TableDrill = { opened: 0, destroyed: 0, failed: 0 };

const sum = (left: TableDrill, right: TableDrill): TableDrill => ({
  opened: left.opened + right.opened,
  destroyed: left.destroyed + right.destroyed,
  failed: left.failed + right.failed,
});

const sealedCells = (spec: AnySealedTable, row: Row) =>
  Object.keys(spec.codecs).flatMap((cell) => {
    const value = row[cell];
    return value instanceof Uint8Array ? [[cell, value] as const] : [];
  });

const openCell = (
  spec: AnySealedTable,
  keys: ScopeKeys | undefined,
  row: Row,
  cell: string,
  value: Uint8Array
): TableDrill => {
  if (keys === undefined) {
    return { ...NO_VALUES, destroyed: 1 };
  }
  try {
    spec.codecs[cell]?.fromBytes(openBytes(keys, spec.aad(cell, row), value));
    return { ...NO_VALUES, opened: 1 };
  } catch (error) {
    return error instanceof KeyDestroyed
      ? { ...NO_VALUES, destroyed: 1 }
      : { ...NO_VALUES, failed: 1 };
  }
};

const groupByScope = (
  rows: readonly { readonly id: string; readonly scope: string }[]
) => {
  const keyIds = new Map<KeyScope, DataKeyId[]>();
  for (const row of rows) {
    const scope = parseKeyScope(row.scope);
    keyIds.set(scope, [...(keyIds.get(scope) ?? []), DataKeyId.make(row.id)]);
  }
  return keyIds;
};

interface Tally {
  readonly failures: string[];
  readonly tables: Record<string, TableDrill>;
}

const tallyRows = (
  tally: Tally,
  spec: AnySealedTable,
  scope: KeyScope,
  keys: ScopeKeys | undefined,
  rows: readonly Row[],
  clock: Clock.Clock
) => {
  for (const row of rows) {
    if (
      spec.readable?.canOpen(row, clock.unsafeCurrentTimeMillis()) === false
    ) {
      continue;
    }
    const scoped = { ...row, [spec.scope[0]]: scopeIdOf(scope) };
    for (const [cell, value] of sealedCells(spec, scoped)) {
      const result = openCell(spec, keys, scoped, cell, value);
      tally.tables[spec.name] = sum(
        tally.tables[spec.name] ?? NO_VALUES,
        result
      );
      if (result.failed > 0) {
        tally.failures.push(`${spec.name}.${cell} in ${scope}`);
      }
    }
  }
};

export const restoreDrill = (registry: SealedRegistry, samplePerScope = 20) =>
  Effect.gen(function* () {
    const keyring = yield* Keyring;
    const db = yield* Database;
    const clock = yield* Clock.clockWith(Effect.succeed);
    const keyIdsByScope = groupByScope(
      yield* Effect.promise(() =>
        db
          .select({ id: dataKey.id, scope: dataKey.scope })
          .from(dataKey)
          .orderBy(asc(dataKey.scope), asc(dataKey.version))
      )
    );
    const tally: Tally = {
      failures: [],
      tables: Object.fromEntries(
        registry.tables.map((spec) => [spec.name, NO_VALUES])
      ),
    };
    let keysUnwrapped = 0;
    let scopesDestroyed = 0;

    for (const [scope, keyIds] of keyIdsByScope) {
      const loaded = yield* Effect.either(keyring.forScope(scope));
      if (Either.isLeft(loaded) && loaded.left._tag === "KeyUnavailable") {
        tally.failures.push(`${scope}: ${loaded.left.reason}`);
        continue;
      }
      const keys = Either.getOrUndefined(loaded);
      keysUnwrapped += keys?.live.length ?? 0;
      scopesDestroyed += keys === undefined ? 1 : 0;
      const tables = registry.tables.filter((spec) =>
        holdsScope(spec.scope[1], scope)
      );
      for (const spec of tables) {
        const rows = yield* Effect.promise(() =>
          sampleRows(
            db,
            spec,
            scope,
            keyIds,
            samplePerScope,
            clock.unsafeCurrentTimeMillis()
          )
        );
        tallyRows(tally, spec, scope, keys, rows, clock);
      }
    }
    const report: DrillReport = {
      scopes: keyIdsByScope.size,
      keysUnwrapped,
      scopesDestroyed,
      tables: tally.tables,
      failures: tally.failures,
    };
    return report;
  }).pipe(Effect.withSpan("restoreDrill"));
