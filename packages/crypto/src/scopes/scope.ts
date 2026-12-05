import { Schema } from "effect";

export const KeyScope = Schema.String.pipe(
  Schema.pattern(
    /^(?:(?:chat|mail|org):[^:\s]+|ledger:[^:\s]+:[^:\s]+(?::[^:\s]+(?::[1-9][0-9]*)?)?)$/
  ),
  Schema.brand("KeyScope")
);
export type KeyScope = typeof KeyScope.Type;

const decodeScope = Schema.decodeSync(KeyScope);
const MAX_REMEMBERED = 10_000;
const known = new Map<string, KeyScope>();

const toScope = (raw: string): KeyScope => {
  const remembered = known.get(raw);
  if (remembered !== undefined) {
    return remembered;
  }
  if (known.size >= MAX_REMEMBERED) {
    known.clear();
  }
  const scope = decodeScope(raw);
  known.set(raw, scope);
  return scope;
};

export const chatScope = (workspaceId: string): KeyScope =>
  toScope(`chat:${workspaceId}`);

export const mailScope = (accountId: string): KeyScope =>
  toScope(`mail:${accountId}`);

export const orgScope = (organizationId: string): KeyScope =>
  toScope(`org:${organizationId}`);

export const ledgerScope = (
  orgId: string,
  sourceId: string,
  target?: string
): KeyScope =>
  toScope(
    target === undefined
      ? `ledger:${orgId}:${sourceId}`
      : `ledger:${orgId}:${sourceId}:${target}`
  );

export const ledgerChannelScope = (
  orgId: string,
  sourceId: string,
  target: string,
  generation: number
): KeyScope => toScope(`${ledgerScope(orgId, sourceId, target)}:${generation}`);

export const parseKeyScope = Schema.decodeUnknownSync(KeyScope);

export const isLedgerScope = (scope: KeyScope) => scope.startsWith("ledger:");
