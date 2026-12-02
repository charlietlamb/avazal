import { expect, test } from "bun:test";
import {
  type GithubDraftOptions,
  TriggerPreviewInput,
} from "@avazal/schema/ambient/triggers/github-draft";
import {
  CurrentMember,
  type Member,
  MemberId,
  OrganizationId,
  UserId,
} from "@avazal/schema/principal";
import { Effect, Schema } from "effect";
import {
  describeGithubDraft,
  previewTrigger,
  TriggerPreviewReader,
} from "../../src/routes/ambient/trigger-preview";

const actor: Member = {
  _tag: "Member",
  organizationId: OrganizationId.make("workspace-a"),
  userId: UserId.make("owner"),
  memberId: MemberId.make("member-a"),
  role: "owner",
  sessionId: "session-a",
};

const input: TriggerPreviewInput = {
  draft: {
    installationId: "42",
    repositoryIds: ["77"],
    baseRefs: ["release/Main"],
    projectScope: "product",
  },
  selector: "opaque_merge_selector",
};

const options: GithubDraftOptions = {
  repositories: [
    {
      id: "77",
      label: "acme/web",
      installationId: "42",
      baseRefs: ["release/Main"],
    },
  ],
  projects: [{ id: "product", label: "Product" }],
};

const unavailable = { outcome: "unavailable", usesCredits: false } as const;

const fakeReader = () => {
  let reads = 0;
  let lists = 0;
  const reader = TriggerPreviewReader.of({
    choices: (member) =>
      Effect.succeed(
        member.organizationId === actor.organizationId &&
          member.userId === actor.userId
          ? options
          : null
      ),
    recordedMerges: () =>
      Effect.sync(() => {
        lists += 1;
        return [{ selector: input.selector, label: "acme/web #1" }];
      }),
    authorizePreview: (member, requested) =>
      Effect.succeed(
        member.organizationId === actor.organizationId &&
          member.userId === actor.userId &&
          requested.selector === input.selector &&
          requested.draft.installationId === input.draft.installationId &&
          requested.draft.projectScope === input.draft.projectScope &&
          requested.draft.repositoryIds.join() === "77" &&
          requested.draft.baseRefs.join() === "release/Main"
          ? Effect.sync(() => {
              reads += 1;
              return "would-link";
            })
          : null
      ),
  });
  return {
    counts: () => ({ reads, lists }),
    run: <A>(effect: Effect.Effect<A, never, CurrentMember>, member = actor) =>
      Effect.runPromise(
        effect.pipe(
          Effect.provideService(CurrentMember, member),
          Effect.provideService(TriggerPreviewReader, reader)
        )
      ),
  };
};

test("preview authorizes actor, enrolled repo, exact branch, project and selector before provider read", async () => {
  const { run, counts } = fakeReader();
  expect(
    await run(previewTrigger(input), {
      ...actor,
      organizationId: OrganizationId.make("workspace-b"),
    })
  ).toEqual(unavailable);
  expect(
    await run(previewTrigger(input), {
      ...actor,
      userId: UserId.make("other-actor"),
    })
  ).toEqual(unavailable);
  expect(
    await run(previewTrigger(input), { ...actor, sessionId: undefined })
  ).toEqual(unavailable);
  for (const draft of [
    { ...input.draft, installationId: "99" },
    { ...input.draft, repositoryIds: ["88"] as const },
    { ...input.draft, baseRefs: ["release/main"] as const },
    { ...input.draft, projectScope: "foreign" },
  ]) {
    expect(await run(previewTrigger({ ...input, draft }))).toEqual(unavailable);
  }
  expect(await run(previewTrigger({ ...input, selector: "missing" }))).toEqual(
    unavailable
  );
  expect(counts().reads).toBe(0);
  for (const count of [1, 2]) {
    expect(await run(previewTrigger(input))).toEqual({
      outcome: "would-link" as const,
      usesCredits: false as const,
    });
    expect(counts().reads).toBe(count);
  }
});

test("Describe narrows the missing field and exposes recorded merges only for fully authorized scope", async () => {
  const { counts, run } = fakeReader();
  const { baseRefs, ...partial } = input.draft;
  expect(await run(describeGithubDraft(partial))).toMatchObject({
    draft: partial,
    missing: ["baseRefs"],
    recordedMerges: [],
  });
  expect(
    await run(
      describeGithubDraft({ ...input.draft, repositoryIds: ["77", "88"] })
    )
  ).toMatchObject({ draft: { projectScope: "product" }, recordedMerges: [] });
  expect(counts().lists).toBe(0);
  expect(await run(describeGithubDraft({ ...partial, baseRefs }))).toEqual({
    _tag: "GithubDraft",
    draft: input.draft,
    missing: [],
    options,
    recordedMerges: [{ selector: input.selector, label: "acme/web #1" }],
  });
  expect(counts()).toEqual({ reads: 0, lists: 1 });
});

test("without a resolver, preview cannot succeed and Describe offers no synthetic choices", async () => {
  const run = <A>(effect: Effect.Effect<A, never, CurrentMember>) =>
    Effect.runPromise(Effect.provideService(effect, CurrentMember, actor));
  expect(await run(previewTrigger(input))).toEqual(unavailable);
  expect(await run(describeGithubDraft(input.draft))).toMatchObject({
    draft: {},
    options: null,
    recordedMerges: [],
  });
});

test("preview rejects URLs, empty scope and wildcard branches at the HTTP schema", () => {
  const decode = Schema.decodeUnknownSync(TriggerPreviewInput);
  expect(() =>
    decode({ ...input, selector: "https://github.com/acme/web/pull/1" })
  ).toThrow();
  expect(() => decode({ ...input, draft: {} })).toThrow();
  expect(() =>
    decode({ ...input, draft: { ...input.draft, baseRefs: ["release/*"] } })
  ).toThrow();
});
