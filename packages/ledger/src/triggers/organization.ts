import { refsOf } from "@avazal/triggers/schema/prompt";
import type { LedgerTriggerDraft } from "../schema/trigger";

export interface SharedSources {
  readonly channels: ReadonlySet<string>;
  readonly github: boolean;
}

export const organizationProblems = (
  { condition, refs = [], when }: LedgerTriggerDraft,
  { channels, github }: SharedSources
) => {
  const [source] = when.sources;
  const problems: string[] = [];
  if (source._tag === "GmailReceived") {
    problems.push(
      "Organization triggers can't use Gmail, which is private to one person."
    );
  } else if (source._tag === "Message") {
    const unshared = source.conditions[0].op.values.filter(
      (id) => !channels.has(id)
    );
    if (unshared.length > 0) {
      problems.push(
        "Organization triggers can only watch Slack channels the organization bot records. Add them under Sources, Organization."
      );
    }
  } else if (!github) {
    problems.push("Connect GitHub for the organization first.");
  }
  if (condition !== undefined) {
    problems.push("Organization triggers don't support conditions yet.");
  }
  if (refsOf(refs, "channel").length === 0) {
    problems.push(
      "An organization trigger posts to a Slack channel. Mention one with #."
    );
  }
  return problems;
};
