import { GithubRepositoryId } from "@avazal/triggers/schema/github-when";
import { Schema } from "effect";
import { ConversationId } from "../chat/ids";
import { describedId } from "../ids/prefixed-id";

export const WorkItemId = describedId(
  Schema.UUID.pipe(Schema.brand("WorkItemId")),
  "A Slack List item that Avazal tracks, its work.id. From tasks_get."
);
export type WorkItemId = typeof WorkItemId.Type;

export const WorkItemPath = Schema.Struct({ id: WorkItemId });
export const WorkItemScope = Schema.Struct({ conversationId: ConversationId });

export const MergeRule = Schema.Struct({
  enabled: Schema.Boolean,
  revision: Schema.NonNegativeInt,
});
export type MergeRule = typeof MergeRule.Type;

export const DevelopmentChip = Schema.Struct({
  kind: Schema.Literal("branch", "pull"),
  label: Schema.String,
  state: Schema.Literal("linked", "open", "closed", "merged", "paused"),
});
export type DevelopmentChip = typeof DevelopmentChip.Type;

export const WorkItem = Schema.Struct({
  id: WorkItemId,
  key: Schema.String,
  mergeRule: MergeRule,
  development: Schema.optional(DevelopmentChip),
  archived: Schema.optional(Schema.Boolean),
});
export type WorkItem = typeof WorkItem.Type;

export const MergeRuleUpdate = Schema.Struct({
  ...WorkItemScope.fields,
  enabled: Schema.Boolean,
});
export type MergeRuleUpdate = typeof MergeRuleUpdate.Type;

export const WorkArchive = Schema.Struct({ archived: Schema.Boolean });
export type WorkArchive = typeof WorkArchive.Type;

export const WorkArchiveUpdate = Schema.Struct({
  ...WorkArchive.fields,
  ...WorkItemScope.fields,
});
export type WorkArchiveUpdate = typeof WorkArchiveUpdate.Type;

export const GithubConnectStart = Schema.Struct({
  next: Schema.String,
  linkAccount: Schema.Boolean,
});

export const GithubConnectStatus = Schema.Struct({
  configured: Schema.Boolean,
  installations: Schema.NonNegativeInt,
});

export const GithubCandidate = Schema.Struct({
  kind: Schema.Literal("branch", "pull"),
  repository: Schema.String,
  title: Schema.String,
  number: Schema.NullOr(Schema.Int),
  url: Schema.String,
});
export type GithubCandidate = typeof GithubCandidate.Type;

export const GithubRepositoryChoice = Schema.Struct({
  id: GithubRepositoryId,
  name: Schema.String,
});
export type GithubRepositoryChoice = typeof GithubRepositoryChoice.Type;

export const GithubInstallState = Schema.Struct({ state: Schema.UUID });

export const GithubSetupParams = Schema.Struct({
  ...GithubInstallState.fields,
  installation_id: Schema.String.pipe(Schema.pattern(/^[1-9]\d*$/)),
});
