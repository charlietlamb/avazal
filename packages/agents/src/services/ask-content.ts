import { createHash } from "node:crypto";
import { RunQuestionId } from "@avazal/harnesses/schema/harness-event";
import {
  type AskAnswer,
  AskExpired,
  AskNotFound,
  NotApprover,
} from "@avazal/schema/agents/runs/decisions-api";
import { QuestionClosed } from "@avazal/schema/agents/runs/errors";
import type { AskAction } from "@avazal/schema/agents/runs/events";
import type { AskId } from "@avazal/schema/agents/runs/ids";
import type { AskInput } from "@avazal/schema/public/run-ask";
import type { Appended } from "../repositories/run-store-shape";

const canonical = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(canonical);
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical((value as Record<string, unknown>)[key])])
    );
  }
  return value;
};

export const contentHash = (value: unknown) =>
  createHash("sha256")
    .update(JSON.stringify(canonical(value)))
    .digest("hex");

export const actionHash = (action: AskAction) => contentHash(action);

const ANSWER_LABEL: Readonly<Record<AskAnswer["decision"], string>> = {
  approved: "Approved",
  edited: "Approved with edits",
  dismissed: "Dismissed",
  replied: "Replied",
};

const answerText = (answer?: AskAnswer) => {
  if (answer === undefined) {
    return "Withdrawn";
  }
  return answer.decision === "replied"
    ? answer.text
    : ANSWER_LABEL[answer.decision];
};

export const askedEvents = (
  id: AskId,
  input: AskInput,
  structured = false
): readonly Appended[] => [
  {
    event: {
      _tag: "Asked",
      questionId: RunQuestionId.make(id),
      text: input.question,
      options: (input.options ?? []).map((label) => ({
        label,
        recommended: false,
      })),
      detail: input.detail,
      link: input.link,
      action: input.action,
      ...(structured ? { approval: true } : {}),
    },
    key: `ask:${id}`,
  },
  { event: { _tag: "StateChanged", state: "needs_input" }, key: null },
];

export const answeredEvents = (
  id: AskId,
  by: string,
  answer?: AskAnswer
): readonly Appended[] => [
  {
    event: {
      _tag: "Answered",
      questionId: RunQuestionId.make(id),
      answer: answerText(answer),
      by,
      decision: answer?.decision,
    },
    key: `answer:${id}`,
  },
  { event: { _tag: "StateChanged", state: "working" }, key: null },
];

export const notFound = () =>
  new AskNotFound({ message: "No ask with that id." });
export const notApprover = () =>
  new NotApprover({
    message: "Only the person who started this run can answer its asks.",
  });
export const closed = () =>
  new QuestionClosed({ message: "That ask is no longer pending." });
export const expired = () =>
  new AskExpired({
    message: "That ask expired. The agent will need to ask again.",
  });
