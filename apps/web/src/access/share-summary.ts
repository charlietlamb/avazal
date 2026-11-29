import type { Grant, GrantList } from "@avazal/schema/access/api";
import type { Level } from "@avazal/schema/access/level";
import { plural } from "@avazal/ui/lib/text/plural";
import { granteeLabel } from "@/access/share-recipients";

export type AccessSummary =
  | { readonly kind: "private" }
  | { readonly kind: "shared"; readonly grants: readonly Grant[] }
  | {
      readonly kind: "received";
      readonly sharedBy: string | null;
      readonly level: Level;
    };

const sharerOf = (list: GrantList, me: string | null) =>
  list.grants.find(
    (grant) => grant.to._tag === "Person" && grant.to.userId === me
  )?.sharedBy?.name ?? null;

export const accessSummary = (
  list: GrantList,
  me: string | null
): AccessSummary => {
  if (!list.access.canShare) {
    return {
      kind: "received",
      sharedBy: sharerOf(list, me),
      level: list.access.level,
    };
  }
  return list.grants.length === 0
    ? { kind: "private" }
    : { kind: "shared", grants: list.grants };
};

export const sharedText = (grants: readonly Grant[]) => {
  const [first, ...rest] = grants;
  if (first === undefined) {
    return "Only you";
  }
  const label = granteeLabel(first.to, first.to.name);
  return rest.length === 0
    ? `Shared with ${label}`
    : `Shared with ${label} and ${plural(rest.length, "other")}`;
};

export const receivedText = (sharedBy: string | null) =>
  sharedBy === null ? "Shared with you" : `Shared with you by ${sharedBy}`;
