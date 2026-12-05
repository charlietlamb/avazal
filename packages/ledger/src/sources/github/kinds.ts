import { Option } from "effect";

const PULL_ACTIONS = new Map([
  ["opened", "opened"],
  ["synchronize", "pushed"],
  ["ready_for_review", "ready"],
  ["review_requested", "review_requested"],
  ["edited", "edited"],
  ["reopened", "reopened"],
]);

const REVIEW_STATES = new Map([
  ["approved", "approved"],
  ["changes_requested", "changes_requested"],
  ["commented", "commented"],
]);

const ISSUE_ACTIONS = new Map([
  ["opened", "opened"],
  ["labeled", "labeled"],
  ["assigned", "assigned"],
  ["closed", "closed"],
  ["reopened", "reopened"],
]);

export const pullKind = (action: string, merged: boolean | undefined) =>
  action === "closed"
    ? Option.some(merged === true ? "merged" : "closed")
    : Option.fromNullable(PULL_ACTIONS.get(action));

export const reviewKind = (action: string, state: string) =>
  action === "submitted"
    ? Option.fromNullable(REVIEW_STATES.get(state.toLowerCase()))
    : Option.none();

export const issueKind = (action: string) =>
  Option.fromNullable(ISSUE_ACTIONS.get(action));

export const commentCreated = (action: string) => action === "created";
