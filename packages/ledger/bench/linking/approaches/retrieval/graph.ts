import { repoOf, str } from "../../../../src/links/joins";
import type { LinkInput } from "../../../../src/links/link-input";
import { pullParts, subjectKind } from "../../../../src/links/subject-kind";
import { type Anchor, mentionsOf, timeOf } from "./cards";
import { rank } from "./rank";

const HOUR = 3_600_000;

export interface Graph {
  readonly members?: (subject: string) => readonly string[];
  readonly person?: (actor: string) => string;
  readonly shipped?: (deploy: string) => readonly string[];
}

export const cuesFor = (
  events: readonly LinkInput[],
  targets: readonly Anchor[]
) => {
  const cues = events.flatMap((event, index) =>
    mentionsOf(event).map((mention) => ({
      ...mention,
      weight:
        (index === 0 ? 1 : 0.5) *
        (mention.hedged || mention.question ? 0.25 : 1),
    }))
  );
  return rank(
    targets.map(({ subject }) => {
      const number = pullParts(subject)?.number;
      const score = Math.max(
        0,
        ...cues.map(
          ({ target, weight }) =>
            weight *
            (Number(target === subject) * 2 + Number(target === number))
        )
      );
      return [subject, score] as const;
    })
  );
};

const shaOf = ({ data }: LinkInput) =>
  (str(data?.mergeCommitSha) ?? str(data?.sha))?.toLowerCase();

const freshness = (age: number, window: number) =>
  age < 0 || age > window ? 0 : 1 / (1 + age / HOUR);

export const graphLists = (
  focal: LinkInput,
  events: readonly LinkInput[],
  conversation: readonly LinkInput[],
  anchors: readonly Anchor[],
  seeds: readonly string[],
  hours: number,
  graph: Graph
) => {
  const focalAt = timeOf(focal);
  const window = hours * HOUR;
  const person = (actor: string) => graph.person?.(actor) ?? actor;
  const actors = new Set(
    conversation.flatMap(({ actor }) => (actor ? [person(actor)] : []))
  );
  const deploys = events.filter(
    ({ subject, occurredAt }) =>
      subjectKind(subject) === "deploy" &&
      freshness(focalAt - Date.parse(occurredAt), window) > 0
  );
  const siblings = new Set(
    seeds
      .slice(0, 3)
      .flatMap((subject) =>
        (graph.members?.(subject) ?? []).filter((member) => member !== subject)
      )
  );
  return [
    rank(
      anchors.map(
        ({ subject, versions, last }) =>
          [
            subject,
            versions.some(({ actor }) => actor && actors.has(person(actor)))
              ? freshness(focalAt - last, window)
              : 0,
          ] as const
      )
    ),
    rank(
      anchors.map(({ subject, kind, mergedAt, versions }) => {
        if (kind !== "pr" || !mergedAt) {
          return [subject, 0] as const;
        }
        const merge = Date.parse(mergedAt);
        const shas = new Set(versions.map(shaOf).filter(Boolean));
        const shipped = deploys.filter(
          (deploy) =>
            timeOf(deploy) >= merge &&
            (graph.shipped?.(deploy.subject).includes(subject) ||
              (repoOf(deploy.subject) === repoOf(subject) &&
                shas.has(shaOf(deploy))))
        );
        return [
          subject,
          Math.max(
            freshness(focalAt - merge, window) * 0.25,
            ...shipped.map((deploy) =>
              freshness(focalAt - timeOf(deploy), window)
            )
          ),
        ] as const;
      })
    ),
    anchors
      .map(({ subject }) => subject)
      .filter((subject) => siblings.has(subject))
      .sort(),
  ];
};
