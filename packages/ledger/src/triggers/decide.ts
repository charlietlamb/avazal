import type {
  GithubRepositoryId,
  LedgerGithubWhen,
} from "@avazal/triggers/schema/github-when";
import { type Selection, selects } from "@avazal/triggers/schema/selection";
import { Option } from "effect";
import { pickFor } from "./catalogue";

export interface Ticket {
  readonly key: string;
  readonly labels: readonly string[];
  readonly title: string;
}

export interface Facts {
  readonly branch?: string;
  readonly occurredAt: Date;
  readonly repo?: string;
  readonly repositoryId?: GithubRepositoryId;
  readonly tickets: readonly Ticket[];
  readonly type: string;
}

export interface Armed {
  readonly enabledAt: Date;
  readonly source: LedgerGithubWhen;
}

export interface Decision {
  readonly cause: string;
  readonly tickets: readonly Ticket[];
}

const fold = (text: string) => text.trim().toLowerCase();

const matches = <A>(selection: Selection<A>, value: A | undefined) =>
  selection._tag === "Any" ||
  (value !== undefined && selects(selection, value));

const labelled = (labels: Selection<string>, tickets: readonly Ticket[]) => {
  if (labels._tag === "Any") {
    return tickets;
  }
  const wanted = new Set(labels.values.map(fold));
  return tickets.filter((ticket) =>
    ticket.labels.some((label) => wanted.has(fold(label)))
  );
};

export const decide = (
  { enabledAt, source }: Armed,
  facts: Facts
): Option.Option<Decision> => {
  const cause = pickFor(source, facts.type);
  if (
    cause === undefined ||
    facts.occurredAt < enabledAt ||
    !matches(source.repositories, facts.repositoryId) ||
    !matches(source.branches, facts.branch)
  ) {
    return Option.none();
  }
  const labels = source.chain?.linearLabels;
  if (labels === undefined) {
    return Option.some({ cause, tickets: [] });
  }
  const tickets = labelled(labels, facts.tickets);
  return labels._tag === "Only" && tickets.length === 0
    ? Option.none()
    : Option.some({ cause, tickets });
};

export interface Candidate {
  readonly eventId: string;
  readonly facts: Facts;
  readonly workId: string;
}

export interface ArmedTrigger {
  readonly destinations: readonly string[];
  readonly enabledAt: Date;
  readonly id: string;
  readonly sources: readonly LedgerGithubWhen[];
}

export const firesOf = (
  triggers: readonly ArmedTrigger[],
  found: readonly Candidate[]
) =>
  found.flatMap(({ eventId, workId, facts }) =>
    triggers.flatMap(({ id, enabledAt, sources, destinations }) =>
      sources.flatMap((source) =>
        Option.toArray(decide({ enabledAt, source }, facts)).flatMap(
          ({ cause }) =>
            destinations.map((destination) => ({
              triggerId: id,
              workId,
              cause,
              destination,
              eventId,
            }))
        )
      )
    )
  );
