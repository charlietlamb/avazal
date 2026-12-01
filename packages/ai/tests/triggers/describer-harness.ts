import { TriggerDescriber } from "@avazal/ambient/ports/trigger-describer";
import type { TriggerDraft } from "@avazal/schema/ambient/triggers/trigger";
import { Effect, Layer, Option } from "effect";
import { triggerDescribeCases } from "../../evals/suites/trigger-describe";
import {
  EVAL_MEMBER,
  EvalKeysLive,
  EvalLookupsLive,
} from "../../evals/trigger-describe/directory";
import { expectedFields } from "../../evals/trigger-describe/expected";
import { makeDraftModelScripted } from "../../src/services/drafts/draft-model-scripted";
import { TriggerDescriberLive } from "../../src/services/triggers/trigger-describer-live";

export const answer = (value: unknown) => ({
  _tag: "Object" as const,
  value: { answer: value },
});

export const rule = (words: object) => ({
  name: "A rule",
  prompt: "Do the thing",
  agent: "Claude",
  ...words,
});

export const makeHarness = () => {
  const scripted = makeDraftModelScripted(() => ({
    _tag: "Unavailable",
    reason: "unused",
  }));
  const layer = TriggerDescriberLive.pipe(
    Layer.provide(Layer.mergeAll(scripted.layer, EvalKeysLive, EvalLookupsLive))
  );
  const describe = (
    text: string,
    current: Option.Option<TriggerDraft> = Option.none()
  ) =>
    Effect.flatMap(TriggerDescriber, (describer) =>
      describer.describe(EVAL_MEMBER, text, current)
    ).pipe(Effect.provide(layer), Effect.runPromise);
  return { scripted, describe };
};

export const draftOfCase = async (id: string) => {
  const cases = await Effect.runPromise(triggerDescribeCases);
  const found = cases.find((testCase) => testCase.id === id);
  const fields = found === undefined ? Option.none() : expectedFields(found);
  if (Option.isNone(fields)) {
    throw new Error(`no drafted case ${id}`);
  }
  return fields.value.draft;
};

export const caseText = async (id: string) => {
  const cases = await Effect.runPromise(triggerDescribeCases);
  const found = cases.find((testCase) => testCase.id === id);
  if (found === undefined) {
    throw new Error(`no case ${id}`);
  }
  return found.text;
};

export const expectedWords = async (id: string) => {
  const cases = await Effect.runPromise(triggerDescribeCases);
  const found = cases.find((testCase) => testCase.id === id);
  if (found === undefined || found.expect.kind === "Clarify") {
    throw new Error(`no drafted case ${id}`);
  }
  const { agent, when, routes } = found.expect;
  return { ...(agent === undefined ? {} : { agent }), when, routes };
};
