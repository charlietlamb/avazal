import { Effect, Layer, Option } from "effect";
import { FakeJudgeLive } from "../../src/links/fake-judge";
import type { OrgMember } from "../../src/links/identity";
import {
  type JudgeDecision,
  LinkJudge,
  type LinkJudgeShape,
} from "../../src/links/judge";
import type { LinkInput } from "../../src/links/link-input";
import { type LinkerOptions, runLinker } from "../../src/links/linker";
import { defaultPolicy, LinkPolicy } from "../../src/links/policy";

type Draft = Pick<LinkInput, "organizationId" | "type" | "subject"> &
  Partial<Omit<LinkInput, "id" | "seq">> & { readonly minute: number };

const BASE = Date.parse("2026-06-01T09:00:00.000Z");

export const inputsOf = (drafts: readonly Draft[]): LinkInput[] =>
  drafts.map(({ minute, ...draft }, i) => ({
    id: `evt_${(i + 1).toString(36).padStart(26, "0")}`,
    seq: i + 1,
    title: draft.subject,
    occurredAt: new Date(BASE + minute * 60_000).toISOString(),
    refs: [],
    ...draft,
  }));

export const policyLayer = (autoAcceptAbove?: number) =>
  Layer.succeed(LinkPolicy, {
    ...defaultPolicy,
    autoAcceptAbove:
      autoAcceptAbove === undefined
        ? Option.none()
        : Option.some(autoAcceptAbove),
  });

export const judgeLayer = (model: string, decide: LinkJudgeShape["decide"]) =>
  Layer.succeed(LinkJudge, LinkJudge.of({ model, decide }));

export const decision = (
  answers: Record<string, number>,
  costUsd = 0
): JudgeDecision => ({
  answers,
  model: "test-judge",
  usage: { inputTokens: 100, outputTokens: 10 },
  costUsd,
  ms: 1,
});

export const link = (
  inputs: readonly LinkInput[],
  options: Partial<LinkerOptions> & { readonly autoAcceptAbove?: number } = {},
  judge: Layer.Layer<LinkJudge> = FakeJudgeLive
) =>
  Effect.runPromise(
    runLinker(inputs, { members: [] as OrgMember[], ...options }).pipe(
      Effect.provide(Layer.merge(policyLayer(options.autoAcceptAbove), judge))
    )
  );
