const TYPED_STATES: ReadonlyMap<string, string> = new Map([
  ["github.pull_request.opened", "open"],
  ["github.pull_request.reopened", "open"],
  ["github.pull_request.closed", "closed"],
  ["github.pull_request.merged", "merged"],
  ["github.issue.opened", "open"],
  ["github.issue.reopened", "open"],
  ["github.issue.closed", "closed"],
]);

export const STATED_TYPE_PREFIX = "linear.issue.";

export const typedLifecycle = [...TYPED_STATES.keys()];

export const lifecycleState = (
  type: string,
  stated: () => Promise<unknown>
): Promise<string | undefined> => {
  const typed = TYPED_STATES.get(type);
  if (typed !== undefined) {
    return Promise.resolve(typed);
  }
  return stated().then((state) =>
    typeof state === "string" ? state.toLowerCase() : undefined
  );
};
