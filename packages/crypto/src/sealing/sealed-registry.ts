import { SealedTableInvariant } from "../errors";
import type { KeyScope } from "../scopes/scope";
import type { AnySealedTable } from "./sealed-table";

export interface SealedBlobs {
  readonly name: string;
  readonly scope: (id: string) => KeyScope;
}

export interface SealedRegistry {
  readonly blobs: readonly SealedBlobs[];
  readonly tables: readonly AnySealedTable[];
}

export const scopeIdOf = (scope: KeyScope) =>
  scope.slice(scope.indexOf(":") + 1);

export const holdsScope = (
  toScope: (id: string) => KeyScope,
  scope: KeyScope
) => toScope(scopeIdOf(scope)) === scope;

export const sealedRegistry = (
  tables: readonly AnySealedTable[],
  blobs: readonly SealedBlobs[] = []
): SealedRegistry => {
  const names = [
    ...tables.flatMap((table) =>
      Object.keys(table.cells).map((cell) => `${table.name}.${cell}`)
    ),
    ...blobs.map((blob) => blob.name),
  ];
  const repeated = names.find((name, index) => names.indexOf(name) !== index);
  if (repeated !== undefined) {
    throw new SealedTableInvariant({
      reason: "duplicate-registration",
      message: `${repeated} is registered twice`,
    });
  }
  return { tables, blobs };
};
