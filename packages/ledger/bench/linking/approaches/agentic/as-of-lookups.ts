import type { LinkInput } from "../../../../src/links/link-input";
import { threadRootOf } from "../../../../src/links/structural";
import { subjectKind } from "../../../../src/links/subject-kind";
import { tokens } from "../../../../src/links/text-tokens";
import { changeEvidence, eventCard, type Observation } from "./evidence";
import type { Lookup } from "./lookup-loop";

interface EventView {
  readonly events: readonly LinkInput[];
  readonly focal: LinkInput;
}

const maxRows = 4;
const activityWindowMs = 168 * 3_600_000;

const earlierFirst = (left: LinkInput, right: LinkInput) =>
  Date.parse(right.occurredAt) - Date.parse(left.occurredAt) ||
  right.seq - left.seq;

const cards = (events: readonly LinkInput[], page = 0) =>
  events
    .toSorted(earlierFirst)
    .slice(page * maxRows, (page + 1) * maxRows)
    .map(eventCard);

export const asOfLookups = (
  { focal, events }: EventView,
  candidateSubjects: ReadonlySet<string>,
  neighbours: () => ReadonlySet<string>,
  expanded = false
): Readonly<Record<string, Lookup<readonly Observation[]>>> => {
  const root = threadRootOf(focal);
  const history = () =>
    events.filter(
      (event) =>
        event.organizationId === focal.organizationId &&
        Date.parse(event.occurredAt) < Date.parse(focal.occurredAt)
    );

  const search = (page = 0) => {
    const query = new Set(tokens(`${focal.title ?? ""} ${focal.text ?? ""}`));
    return history()
      .map((event) => ({
        event,
        score: tokens(`${event.title ?? ""} ${event.text ?? ""}`).filter(
          (term) => query.has(term)
        ).length,
      }))
      .filter(({ score }) => score > 0)
      .sort(
        (left, right) =>
          right.score - left.score || earlierFirst(left.event, right.event)
      )
      .slice(page * maxRows, (page + 1) * maxRows)
      .map(({ event }) => eventCard(event));
  };
  const thread = (page = 0) =>
    cards(
      history().filter((event) => threadRootOf(event) === root),
      page
    );
  const activity = (page = 0) =>
    cards(
      history().filter(
        (event) =>
          event.actor === focal.actor &&
          threadRootOf(event) !== root &&
          Date.parse(focal.occurredAt) - Date.parse(event.occurredAt) <=
            activityWindowMs
      ),
      page
    );

  return {
    search: {
      description: "Find earlier records sharing terms with the focal event",
      read: () => search(),
    },
    neighbours: {
      description:
        "Read earlier evidence one trusted edge away from a candidate",
      read: () => {
        const subjects = neighbours();
        return cards(history().filter(({ subject }) => subjects.has(subject)));
      },
    },
    ...(focal.subject.startsWith("slack:") && {
      thread: {
        description: "Read previous messages in the same Slack thread",
        read: () => thread(),
      },
    }),
    changes: {
      description:
        "Inspect visible candidate PR paths or recorded diff snippets and recent deploy manifests",
      read: () =>
        [
          ...history()
            .filter(
              ({ subject }) =>
                candidateSubjects.has(subject) && subjectKind(subject) === "pr"
            )
            .sort(earlierFirst)
            .slice(0, 3),
          ...(subjectKind(focal.subject) === "deploy"
            ? [focal]
            : history()
                .filter(({ subject }) => subjectKind(subject) === "deploy")
                .sort(earlierFirst)
                .slice(0, 1)),
        ].map(changeEvidence),
    },
    ...(focal.actor && {
      activity: {
        description: "Read other recent work by the same recorded actor",
        read: () => activity(),
      },
    }),
    ...(expanded && {
      "search-older": {
        description:
          "Read the next page of earlier search hits after the top four",
        read: () => search(1),
      },
      "candidate-history": {
        description:
          "Read older revisions of shortlisted PRs, tickets, or related records",
        read: () =>
          cards(
            [
              ...Map.groupBy(
                history()
                  .filter(({ subject }) => candidateSubjects.has(subject))
                  .sort(earlierFirst),
                ({ subject }) => subject
              ).values(),
            ].flatMap((revisions) => revisions.slice(1))
          ),
      },
      "deploy-history": {
        description:
          "Inspect recorded manifests from earlier deployments after the most recent one",
        read: () =>
          history()
            .filter(({ subject }) => subjectKind(subject) === "deploy")
            .sort(earlierFirst)
            .slice(1, maxRows + 1)
            .map(changeEvidence),
      },
      ...(focal.subject.startsWith("slack:") && {
        "thread-older": {
          description:
            "Read earlier same-thread messages beyond the four most recent",
          read: () => thread(1),
        },
      }),
      ...(focal.actor && {
        "activity-older": {
          description:
            "Read earlier same-actor activity beyond the four most recent records",
          read: () => activity(1),
        },
      }),
    }),
  };
};
