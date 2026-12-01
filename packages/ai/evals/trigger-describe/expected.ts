import type {
  ReportRoute,
  TriggerAgent,
  TriggerDraft,
  TriggerWhen,
} from "@avazal/schema/ambient/triggers/trigger";
import { Either, Option } from "effect";
import { resolveDescribed } from "../../src/domain/triggers/resolve-draft";
import { promptOf, type TriggerDescribeCase } from "./case";
import { EVAL_DIRECTORY } from "./directory";

export interface ExpectedFields {
  readonly agent: TriggerAgent;
  readonly asksFirst: boolean;
  readonly draft: TriggerDraft;
  readonly routes: readonly ReportRoute[];
  readonly unsupported: readonly string[];
  readonly when: TriggerWhen;
}

export const expectedFields = (
  testCase: TriggerDescribeCase
): Option.Option<ExpectedFields> => {
  const { expect, scope = "personal" } = testCase;
  if (expect.kind === "Clarify") {
    return Option.none();
  }
  const { asksFirst, ...words } = expect;
  const { draft, unsupported } = Either.getOrThrowWith(
    resolveDescribed(words, {
      ...promptOf(testCase),
      scope,
      current: Option.none(),
      directory: EVAL_DIRECTORY,
    }),
    ({ question }) =>
      new Error(`case expectation does not resolve: ${question}`)
  );
  return Option.some({
    draft,
    agent: draft.agent,
    when: draft.when,
    routes: draft.routes ?? [],
    unsupported,
    asksFirst,
  });
};
