import type {
  ReportRoute,
  TriggerAgent,
  TriggerDraft,
  TriggerWhen,
} from "@avazal/schema/ambient/triggers/trigger";
import { Either, Option } from "effect";
import { resolveDescribed } from "../../src/domain/triggers/resolve-draft";
import type { TriggerDescribeCase } from "./case";
import { EVAL_DIRECTORY } from "./directory";

export interface ExpectedFields {
  readonly agent: TriggerAgent;
  readonly asksFirst: boolean;
  readonly draft: TriggerDraft;
  readonly routes: readonly ReportRoute[];
  readonly when: TriggerWhen;
}

export const expectedFields = ({
  expect,
}: TriggerDescribeCase): Option.Option<ExpectedFields> => {
  if (expect.kind === "Clarify") {
    return Option.none();
  }
  const { asksFirst, ...words } = expect;
  const { draft } = Either.getOrThrowWith(
    resolveDescribed(
      { name: "expected", prompt: "expected", ...words },
      { text: "post", current: Option.none(), directory: EVAL_DIRECTORY }
    ),
    ({ question }) =>
      new Error(`case expectation does not resolve: ${question}`)
  );
  return Option.some({
    draft,
    agent: draft.agent,
    when: draft.when,
    routes: draft.routes ?? [],
    asksFirst,
  });
};
