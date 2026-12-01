import { TriggerDescriber } from "@avazal/ambient/ports/trigger-describer";
import type { DescribeInput } from "@avazal/schema/ambient/triggers/describe";
import { Effect, Layer, Option } from "effect";
import { triggerDescribeCases } from "../../evals/suites/trigger-describe";
import { promptOf } from "../../evals/trigger-describe/case";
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

export const makeHarness = () => {
  const scripted = makeDraftModelScripted(() => ({
    _tag: "Unavailable",
    reason: "unused",
  }));
  const layer = TriggerDescriberLive.pipe(
    Layer.provide(Layer.mergeAll(scripted.layer, EvalKeysLive, EvalLookupsLive))
  );
  const describe = (text: string, rest: Omit<DescribeInput, "text"> = {}) =>
    Effect.flatMap(TriggerDescriber, (describer) =>
      describer.describe(EVAL_MEMBER, { text, ...rest })
    ).pipe(Effect.provide(layer), Effect.runPromise);
  const describeCase = async (id: string) => {
    const { text, refs } = await caseInput(id);
    return describe(text, { refs });
  };
  return { scripted, describe, describeCase };
};

const findCase = async (id: string) => {
  const cases = await Effect.runPromise(triggerDescribeCases);
  const found = cases.find((testCase) => testCase.id === id);
  if (found === undefined) {
    throw new Error(`no case ${id}`);
  }
  return found;
};

export const draftOfCase = async (id: string) => {
  const fields = expectedFields(await findCase(id));
  if (Option.isNone(fields)) {
    throw new Error(`no drafted case ${id}`);
  }
  return fields.value.draft;
};

export const caseInput = async (id: string) => promptOf(await findCase(id));

export const expectedWords = async (id: string) => {
  const { expect } = await findCase(id);
  if (expect.kind === "Clarify") {
    throw new Error(`no drafted case ${id}`);
  }
  const { agent, when, routes, unsupported } = expect;
  return {
    ...(agent === undefined ? {} : { agent }),
    when,
    routes,
    unsupported,
  };
};
