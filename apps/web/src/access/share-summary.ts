import { plural } from "@avazal/ui/lib/text/plural";
import type { Grant, GrantList, Level } from "@/access/share-api";
import { granteeLabel } from "@/access/share-recipients";

export type AccessSummary =
  | { readonly kind: "private" }
  | { readonly kind: "shared"; readonly grants: readonly Grant[] }
  | {
      readonly kind: "received";
      readonly owner: GrantList["owner"];
      readonly level: Level;
    };

const isOwner = (list: GrantList) => list.owner.userId === list.viewer.userId;

export const accessSummary = (list: GrantList): AccessSummary => {
  if (!isOwner(list)) {
    return { kind: "received", owner: list.owner, level: list.viewer.level };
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
  const label = granteeLabel(first.to, first.name);
  return rest.length === 0
    ? `Shared with ${label}`
    : `Shared with ${label} and ${plural(rest.length, "other")}`;
};
