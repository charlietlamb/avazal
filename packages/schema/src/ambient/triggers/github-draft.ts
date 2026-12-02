import { Schema } from "effect";

const Id = Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(128));
const Label = Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(256));
const BaseRef = Label.pipe(Schema.pattern(/^[^\s*?[\]~^:\\]+$/));
const MergeSelector = Schema.String.pipe(
  Schema.maxLength(1024),
  Schema.pattern(/^[A-Za-z0-9_-]+$/)
);

export const GithubDraftScope = Schema.Struct({
  installationId: Id,
  repositoryIds: Schema.NonEmptyArray(Id).pipe(Schema.maxItems(50)),
  baseRefs: Schema.NonEmptyArray(BaseRef).pipe(Schema.maxItems(50)),
  projectScope: Id,
});
export type GithubDraftScope = typeof GithubDraftScope.Type;

export const GithubDraft = Schema.partial(GithubDraftScope);
export type GithubDraft = typeof GithubDraft.Type;

const MissingField = Schema.Literal(
  "installationId",
  "repositoryIds",
  "baseRefs",
  "projectScope"
);

const Choice = Schema.Struct({ id: Id, label: Label });

export const GithubDraftOptions = Schema.Struct({
  repositories: Schema.Array(
    Schema.Struct({
      ...Choice.fields,
      installationId: Id,
      baseRefs: Schema.Array(BaseRef),
    })
  ),
  projects: Schema.Array(Choice),
});
export type GithubDraftOptions = typeof GithubDraftOptions.Type;

const RecordedMergeChoice = Schema.Struct({
  selector: MergeSelector,
  label: Label,
});
export type RecordedMergeChoice = typeof RecordedMergeChoice.Type;

export const GithubDraftReply = Schema.TaggedStruct("GithubDraft", {
  draft: GithubDraft,
  missing: Schema.Array(MissingField),
  options: Schema.NullOr(GithubDraftOptions),
  recordedMerges: Schema.Array(RecordedMergeChoice),
});
export type GithubDraftReply = typeof GithubDraftReply.Type;

export const TriggerPreviewInput = Schema.Struct({
  draft: GithubDraftScope,
  selector: MergeSelector,
});
export type TriggerPreviewInput = typeof TriggerPreviewInput.Type;

export const TriggerPreviewReply = Schema.Struct({
  outcome: Schema.Literal(
    "would-link",
    "already-linked",
    "no-match",
    "blocked",
    "unavailable"
  ),
  usesCredits: Schema.Literal(false),
});
export type TriggerPreviewReply = typeof TriggerPreviewReply.Type;

const PR_MERGE = /\b(?:prs?|pull requests?)\b[^.!?\n]*\bmerg(?:e|es|ed)\b/i;
const MERGE_PR = /\bmerg(?:e|es|ed)\b[^.!?\n]*\b(?:prs?|pull requests?)\b/i;

export const wantsGithubMerge = (text: string) =>
  PR_MERGE.test(text) || MERGE_PR.test(text);
