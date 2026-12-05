import type { LinkModel } from "../model/link-model";
import { inRoles } from "../model/roles";
import type { Names, Role } from "../model/rows";

interface Ends {
  readonly from: Role | undefined;
  readonly to: Role | undefined;
}

const endsMatch = (
  rule: { readonly from?: readonly string[]; readonly to?: readonly string[] },
  ends: Ends
) => inRoles(rule.from, ends.from) && inRoles(rule.to, ends.to);

export const structureRule = (model: LinkModel, key: string, ends: Ends) =>
  model.rules.find(
    (rule) =>
      rule.kind === "structure" &&
      (rule.key ?? []).includes(key) &&
      endsMatch(rule, ends)
  );

export interface Cited {
  readonly cue: string | undefined;
  readonly names: Names;
  readonly pattern: string;
}

export const referenceRule = (model: LinkModel, cited: Cited, ends: Ends) =>
  model.rules.find(
    (rule) =>
      rule.kind === "reference" &&
      (rule.cue === undefined || rule.cue === cited.cue) &&
      (rule.names === undefined || rule.names.includes(cited.names)) &&
      (rule.given === undefined ||
        rule.given.some(
          (name) => name === cited.pattern || name === cited.cue
        )) &&
      endsMatch(rule, ends)
  );
