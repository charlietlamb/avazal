import type { ProjectedEvent } from "./projection-schema";

const pull = "github.pull_request.";
const issue = "linear.issue.";
const terminal = new Set([
  "closed",
  "completed",
  "done",
  "merged",
  "canceled",
  "cancelled",
]);
const started = new Set(["created", "opened", "reopened"]);
const updated = new Set(["updated", "state_changed"]);
const orderTime = ({ occurredAt }: ProjectedEvent) =>
  occurredAt.slice(0, 19) + occurredAt.slice(20, -1).padEnd(6, "0");

const lifecycleState = (event: ProjectedEvent) => {
  const prefix = event.type.startsWith(pull) ? pull : issue;
  if (!event.type.startsWith(prefix)) {
    return;
  }
  const action = event.type.slice(prefix.length);
  if (prefix === issue && updated.has(action) && event.status) {
    return terminal.has(event.status.toLowerCase()) ? "closed" : "open";
  }
  if (
    terminal.has(action) ||
    (prefix === issue &&
      action === "created" &&
      event.status &&
      terminal.has(event.status.toLowerCase()))
  ) {
    return "closed";
  }
  if (started.has(action)) {
    return "open";
  }
};

export const workAnchor = (events: readonly ProjectedEvent[]) => {
  let firstSeq = Number.POSITIVE_INFINITY;
  let latest: ProjectedEvent | undefined;
  let state: ReturnType<typeof lifecycleState>;
  for (const event of events) {
    firstSeq = Math.min(firstSeq, event.seq);
    const next = lifecycleState(event);
    if (
      next &&
      (!latest ||
        orderTime(event) > orderTime(latest) ||
        (orderTime(event) === orderTime(latest) && event.seq > latest.seq))
    ) {
      latest = event;
      state = next;
    }
  }
  return latest && state
    ? {
        subject: latest.subject,
        firstSeq,
        closedAtSeq: state === "closed" ? latest.seq : undefined,
      }
    : undefined;
};

type Anchor = NonNullable<ReturnType<typeof workAnchor>>;

export const workLifecycle = (anchor: Anchor, anchors: readonly Anchor[]) => {
  const closes = anchors.map(({ closedAtSeq }) => closedAtSeq);
  return closes.every((seq) => seq !== undefined)
    ? {
        state: "closed" as const,
        openedAtSeq: anchor.firstSeq,
        closedAtSeq: Math.max(...closes),
      }
    : { state: "open" as const, openedAtSeq: anchor.firstSeq };
};
