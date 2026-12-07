import type { EventView } from "@/ledger/api/contract/event";

export type PullRequestStatus = "open" | "draft" | "merged" | "closed";

const PULL_REQUEST = "github.pull_request.";
const MERGED = `${PULL_REQUEST}merged`;

const inOrder = (a: EventView, b: EventView) =>
  Date.parse(a.occurredAt) - Date.parse(b.occurredAt) || a.seq - b.seq;

const historyOf = (event: EventView, events: readonly EventView[]) =>
  [...events.filter(({ id }) => id !== event.id), event]
    .filter(
      ({ subject, type }) =>
        subject === event.subject && type.startsWith(PULL_REQUEST)
    )
    .toSorted(inOrder);

const statusOf = ({ type, data }: EventView): PullRequestStatus => {
  if (type === MERGED || data?.state === "merged") {
    return "merged";
  }
  if (type === `${PULL_REQUEST}closed` || data?.state === "closed") {
    return "closed";
  }
  return data?.draft === true ? "draft" : "open";
};

const carriesStatus = ({ type, data }: EventView) =>
  type === MERGED ||
  type === `${PULL_REQUEST}closed` ||
  typeof data?.state === "string" ||
  typeof data?.draft === "boolean";

export const pullRequestStatus = (
  event: EventView,
  events: readonly EventView[]
): PullRequestStatus =>
  statusOf(historyOf(event, events).findLast(carriesStatus) ?? event);

const commitsOf = ({ data }: EventView) =>
  typeof data?.commits === "number" ? data.commits : undefined;

export const pushedCommits = (
  event: EventView,
  events: readonly EventView[]
) => {
  const history = historyOf(event, events);
  const before = history
    .slice(0, history.indexOf(event))
    .findLast((earlier) => commitsOf(earlier) !== undefined);
  const total = commitsOf(event);
  const prior = before && commitsOf(before);
  const count = total === undefined || prior === undefined ? 0 : total - prior;
  return count > 0 ? count : undefined;
};

const mergeKeyOf = ({ type, data }: EventView) =>
  type === MERGED && typeof data?.mergeCommitSha === "string"
    ? [`${String(data.base)}@${data.mergeCommitSha}`]
    : [];

export const withoutMergeCommits = (events: readonly EventView[]) => {
  const merges = new Set(events.flatMap(mergeKeyOf));
  return events.filter(
    ({ type, data }) =>
      !(
        type === "github.commit.pushed" &&
        merges.has(`${String(data?.branch)}@${String(data?.sha)}`)
      )
  );
};
