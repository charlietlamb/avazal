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

const cards = (events: readonly LinkInput[]) =>
  events.toSorted(earlierFirst).slice(0, maxRows).map(eventCard);

export const asOfLookups = (
  { focal, events }: EventView,
  candidateSubjects: ReadonlySet<string>,
  neighbours: () => ReadonlySet<string>
): Readonly<Record<string, Lookup<readonly Observation[]>>> => {
  const root = threadRootOf(focal);
  const history = () =>
    events.filter(
      (event) =>
        event.organizationId === focal.organizationId &&
        Date.parse(event.occurredAt) < Date.parse(focal.occurredAt)
    );

  return {
    search: {
      description: "Find earlier records sharing terms with the focal event",
      read: () => {
        const query = new Set(
          tokens(`${focal.title ?? ""} ${focal.text ?? ""}`)
        );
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
          .slice(0, maxRows)
          .map(({ event }) => eventCard(event));
      },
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
        read: () =>
          cards(history().filter((event) => threadRootOf(event) === root)),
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
        read: () =>
          cards(
            history().filter(
              (event) =>
                event.actor === focal.actor &&
                threadRootOf(event) !== root &&
                Date.parse(focal.occurredAt) - Date.parse(event.occurredAt) <=
                  activityWindowMs
            )
          ),
      },
    }),
  };
};
