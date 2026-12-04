import type { Rel } from "../../schema/relation";
import type { LinkModel } from "./link-model";
import { type Rule, scoredKinds } from "./rule";

const ownerSet = (model: LinkModel, role: string, path: string) =>
  model.roles.some(
    (row) =>
      row.name === role &&
      row.fields.some(
        (field) => field.path === path && field.author === "owner"
      )
  );

export const trusted = (model: LinkModel, rule: Rule, chosen?: Rel) => {
  if (rule.kind === "asserted" || rule.kind === "decision") {
    return true;
  }
  if (rule.kind === "structure") {
    const keys = model.keys.filter((key) => rule.key?.includes(key.name));
    return (
      keys.length > 0 &&
      keys.every(
        (key) =>
          key.unique &&
          key.claim.every((path) => ownerSet(model, key.owner, path))
      )
    );
  }
  const unit = rule.question === "choice" ? chosen : undefined;
  return (
    scoredKinds.has(rule.kind) &&
    (rule.receipts ?? []).some((receipt) => receipt.relation === unit)
  );
};
