import { Schema } from "effect";
import { OrganizationId, UserId } from "../../principal";
import { GitHubMerge } from "./native-event";
import { TriggerId } from "./trigger-id";

const PositiveId = Schema.Int.pipe(Schema.positive());

export const GitHubNativeSelection = Schema.Struct({
  organizationId: OrganizationId,
  actorUserId: UserId,
  ruleId: TriggerId,
  ruleRevision: Schema.Int.pipe(Schema.positive()),
  scope: Schema.Struct({
    installationId: PositiveId,
    repositoryIds: Schema.NonEmptyArray(PositiveId),
    baseRefs: Schema.NonEmptyArray(Schema.NonEmptyString),
    projectScope: Schema.NonEmptyTrimmedString,
  }),
});
export type GitHubNativeSelection = typeof GitHubNativeSelection.Type;

export const GitHubNativeInput = Schema.TaggedStruct("GitHubExactLink", {
  selection: GitHubNativeSelection,
  event: GitHubMerge,
});
export type GitHubNativeInput = typeof GitHubNativeInput.Type;
