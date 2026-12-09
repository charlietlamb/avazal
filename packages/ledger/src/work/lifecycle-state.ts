const TYPED_STATES: ReadonlyMap<string, string> = new Map([
  ["github.pull_request.opened", "open"],
  ["github.pull_request.reopened", "open"],
  ["github.pull_request.closed", "closed"],
  ["github.pull_request.merged", "merged"],
  ["github.issue.opened", "open"],
  ["github.issue.reopened", "open"],
  ["github.issue.closed", "closed"],
]);

const STATE_TYPES: ReadonlySet<string> = new Set([
  "triage",
  "backlog",
  "unstarted",
  "started",
  "completed",
  "canceled",
]);

export const STATED_TYPE_PREFIX = "linear.issue.";

export const typedLifecycle = [...TYPED_STATES.keys()];

const lowered = (value: unknown) =>
  typeof value === "string" ? value.toLowerCase() : undefined;

export const workflowStateOf = (data: unknown) => {
  const { state, stateType } = (data ?? {}) as Record<string, unknown>;
  const kind = lowered(stateType);
  return kind !== undefined && STATE_TYPES.has(kind) ? kind : lowered(state);
};

export const lifecycleState = (
  type: string,
  data: () => Promise<unknown>
): Promise<string | undefined> => {
  const typed = TYPED_STATES.get(type);
  return typed === undefined
    ? data().then(workflowStateOf)
    : Promise.resolve(typed);
};
