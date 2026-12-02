import {
  type GithubDraft,
  type GithubDraftOptions,
  type GithubDraftReply,
  GithubDraftScope,
  type RecordedMergeChoice,
  type TriggerPreviewInput,
  type TriggerPreviewReply,
} from "@avazal/schema/ambient/triggers/github-draft";
import { CurrentMember, type Member } from "@avazal/schema/principal";
import { Context, Effect, Option, Schema } from "effect";

type PreviewOutcome = TriggerPreviewReply["outcome"];

export class TriggerPreviewReader extends Context.Tag(
  "@avazal/server/TriggerPreviewReader"
)<
  TriggerPreviewReader,
  {
    readonly choices: (
      actor: Member
    ) => Effect.Effect<GithubDraftOptions | null>;
    readonly recordedMerges: (
      actor: Member,
      draft: GithubDraftScope
    ) => Effect.Effect<readonly RecordedMergeChoice[]>;
    readonly authorizePreview: (
      actor: Member,
      input: TriggerPreviewInput
    ) => Effect.Effect<Effect.Effect<PreviewOutcome> | null>;
  }
>() {}

const readContext = Effect.gen(function* () {
  const actor = yield* CurrentMember;
  const reader = yield* Effect.serviceOption(TriggerPreviewReader);
  if (
    actor.agent !== undefined ||
    actor.sessionId === undefined ||
    Option.isNone(reader)
  ) {
    return null;
  }
  return { actor, reader: reader.value };
});

export const previewTrigger = Effect.fn("TriggerPreview.evaluate")(function* (
  input: TriggerPreviewInput
) {
  const context = yield* readContext;
  const unavailable: TriggerPreviewReply = {
    outcome: "unavailable",
    usesCredits: false,
  };
  if (context === null) {
    return unavailable;
  }
  const evaluate = yield* context.reader.authorizePreview(context.actor, input);
  if (evaluate === null) {
    return unavailable;
  }
  const outcome = yield* evaluate;
  return { outcome, usesCredits: false } satisfies TriggerPreviewReply;
});

const decodeScope = Schema.decodeUnknownOption(GithubDraftScope);

const authorizedDraft = (
  input: GithubDraft,
  options: GithubDraftOptions | null
): GithubDraft => {
  if (options === null) {
    return {};
  }
  const { installationId, repositoryIds, baseRefs, projectScope } = input;
  const repos = options.repositories.filter(
    (repo) =>
      repo.installationId === installationId && repositoryIds?.includes(repo.id)
  );
  const repoScope =
    repositoryIds !== undefined &&
    repos.length === repositoryIds.length &&
    repositoryIds.every((id) => repos.some((repo) => repo.id === id));
  const refsInScope =
    repoScope &&
    baseRefs?.every((ref) =>
      repos.every((repo) => repo.baseRefs.includes(ref))
    );
  return {
    ...(repoScope ? { installationId, repositoryIds } : {}),
    ...(refsInScope ? { baseRefs } : {}),
    ...(options.projects.some(({ id }) => id === projectScope)
      ? { projectScope }
      : {}),
  };
};

export const describeGithubDraft = Effect.fn("TriggerPreview.describe")(
  function* (input: GithubDraft = {}) {
    const context = yield* readContext;
    const options =
      context === null ? null : yield* context.reader.choices(context.actor);
    const draft = authorizedDraft(input, options);
    const missing: GithubDraftReply["missing"] =
      draft.repositoryIds === undefined
        ? ["installationId", "repositoryIds"]
        : [];
    const scope = decodeScope(draft);
    const recordedMerges =
      context === null || Option.isNone(scope)
        ? []
        : yield* context.reader.recordedMerges(context.actor, scope.value);
    return {
      _tag: "GithubDraft",
      draft,
      missing: [
        ...missing,
        ...(draft.baseRefs === undefined && draft.repositoryIds !== undefined
          ? (["baseRefs"] as const)
          : []),
        ...(draft.projectScope === undefined
          ? (["projectScope"] as const)
          : []),
      ],
      options,
      recordedMerges,
    } satisfies GithubDraftReply;
  }
);
