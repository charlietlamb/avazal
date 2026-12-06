import {
  ISSUE_ACTIONS,
  PULL_ACTIONS,
  REVIEW_STATES,
} from "@avazal/triggers/github/github-event";
import { Option } from "effect";

const LEDGER_PULL_ACTIONS = new Map<string, string>([
  ...PULL_ACTIONS,
  ["edited", "edited"],
  ["reopened", "reopened"],
  ["review_request_removed", "review_request_removed"],
]);

export const pullScopeKind = (kind: string) =>
  kind === "review_request_removed" ? "review_requested" : kind;

export const pullKind = (action: string, merged: boolean | undefined) =>
  action === "closed"
    ? Option.some(merged === true ? "merged" : "closed")
    : Option.fromNullable(LEDGER_PULL_ACTIONS.get(action));

export const reviewKind = (action: string, state: string) =>
  action === "submitted"
    ? Option.fromNullable(REVIEW_STATES.get(state.toLowerCase()))
    : Option.none();

export const issueKind = (action: string) =>
  Option.fromNullable(ISSUE_ACTIONS.get(action));

export const commentCreated = (action: string) => action === "created";
