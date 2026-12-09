import type { GithubRepositoryId } from "@avazal/triggers/schema/github-when";
import { type Selection, selects } from "@avazal/triggers/schema/selection";
import { Option } from "effect";
import type { LedgerTriggerSource } from "../schema/trigger";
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
  readonly slack?: {
    readonly channelId: string;
    readonly reply: boolean;
    readonly bot: boolean;
    readonly sourceId?: string | undefined;
    readonly channelName?: string | undefined;
    readonly authorName?: string | undefined;
    readonly messageText?: string | undefined;
  };
  readonly text?: string;
  readonly tickets: readonly Ticket[];
  readonly title?: string;
  readonly type: string;
  readonly url?: string;
}

export interface Armed {
  readonly enabledAt: Date;
  readonly source: LedgerTriggerSource;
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
  if (source._tag === "GmailReceived" || facts.occurredAt < enabledAt) {
    return Option.none();
  }
  if (source._tag === "Message") {
    const slack = facts.slack;
    const channels = source.conditions[0]?.op.values;
    if (
      slack === undefined ||
      (channels !== undefined && !channels.includes(slack.channelId))
    ) {
      return Option.none();
    }
    return Option.map(
      Option.fromNullable(
        pickFor(source, facts.type, slack.reply ? "reply" : "message")
      ),
      (cause) => ({ cause, tickets: [] })
    );
  }
  const cause = pickFor(source, facts.type);
  if (
    cause === undefined ||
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
  readonly sources: readonly LedgerTriggerSource[];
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
