import type { GithubRepositoryId } from "@avazal/triggers/schema/github-when";
import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { type EventBody, openBody } from "../../store/event-body";
import { Instant, Nullable } from "../../store/event-columns";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { type Audience, liveAt, visible } from "../../store/visible";
import { eventFor } from "../catalogue";
import {
  type Candidate,
  type Facts,
  MAX_FACT_TEXT,
  type Ticket,
} from "../decide";
import { liveCandidate } from "./live-candidate";
import { slackCandidates } from "./slack-candidates";

const ISSUE_PREFIX = "linear:";

const CandidateRow = Schema.Struct({
  event_id: Schema.String,
  seq: Schema.NumberFromString,
  type: Schema.String,
  occurred_at: Instant,
  body: Schema.Uint8ArrayFromSelf,
  work_id: Schema.String,
  ticket: Nullable(Schema.String),
  ticket_event: Nullable(Schema.String),
  ticket_body: Nullable(Schema.Uint8ArrayFromSelf),
});
type CandidateRow = typeof CandidateRow.Type;

export interface Window {
  readonly after: number;
  readonly eventId?: string;
  readonly since: Date;
  readonly slackMember?: string;
  readonly types: readonly string[];
  readonly upTo: number;
}

const MEMBER = sql`in ('part_of', 'touches')`;

const candidateRows = (
  db: LedgerReader,
  audience: Audience,
  { after, upTo, since, types, eventId }: Window
) => {
  const { orgId } = audience;
  const pinned = eventId === undefined ? sql`` : sql` and e.id = ${eventId}`;
  const picked = sql`e.type = any(${textArray(types)}) and e.occurred_at >= ${since} and ${visible(audience, upTo)} and ${liveCandidate(upTo)}${pinned}`;
  return select(
    db,
    CandidateRow,
    sql`with hits as (
        select e.id, m.work_id
        from ledger.events e
        join ledger.work_members m on m.org_id = e.org_id and m.subject = e.subject
          and m.kind ${MEMBER} and ${liveAt("m", upTo)}
        where e.seq > ${after} and ${picked}
        union
        select e.id, d.work_id
        from ledger.work_members n
        join ledger.work_members d on d.org_id = n.org_id and d.work_id = n.work_id
          and d.kind ${MEMBER} and ${liveAt("d", upTo)}
        join ledger.events e on e.org_id = d.org_id and e.subject = d.subject
        where n.org_id = ${orgId} and n.seq > ${after} and n.seq <= ${upTo} and ${picked}
      )
      select h.id as event_id, x.seq::text as seq, x.type, x.occurred_at, x.body, h.work_id,
        t.subject as ticket, k.id as ticket_event, k.body as ticket_body
      from hits h
      join ledger.events x on x.org_id = ${orgId} and x.id = h.id
      left join ledger.work_members t on t.org_id = ${orgId} and t.work_id = h.work_id
        and t.kind = 'part_of' and ${liveAt("t", upTo)} and starts_with(t.subject, ${ISSUE_PREFIX})
      left join lateral (
        select e.id, e.body from ledger.events e
        where e.subject = t.subject and starts_with(e.type, 'linear.issue.')
          and e.seq <= x.seq and ${visible(audience, upTo)}
        order by e.seq desc limit 1
      ) k on true
      order by x.seq, h.work_id, t.subject`
  );
};

const text = (value: unknown) =>
  typeof value === "string" ? value : undefined;

const labelsOf = (value: unknown) =>
  Array.isArray(value)
    ? value.filter((label) => typeof label === "string")
    : [];

const ticketOf = (orgId: string, row: CandidateRow) => {
  const { ticket, ticket_event: eventId, ticket_body: sealed } = row;
  if (ticket === undefined || eventId === undefined || sealed === undefined) {
    return Effect.succeedNone;
  }
  return Effect.map(openBody(orgId, eventId, sealed), (opened) =>
    Option.map(opened, (body: EventBody) => ({
      key: ticket.slice(ISSUE_PREFIX.length),
      title: body.title,
      ...(body.url === undefined ? {} : { url: body.url }),
      labels: labelsOf(body.data?.labels),
    }))
  );
};

const factsOf = (
  row: CandidateRow,
  body: EventBody,
  tickets: Ticket[]
): Facts => {
  const repositoryId = text(body.data?.repositoryId);
  const branch = text(body.data?.branch ?? body.data?.base);
  const repo = text(body.data?.repo);
  return {
    type: row.type,
    occurredAt: row.occurred_at,
    tickets,
    title: body.title,
    ...(body.url === undefined ? {} : { url: body.url }),
    ...(body.text === undefined
      ? {}
      : { text: body.text.slice(0, MAX_FACT_TEXT) }),
    ...(repo === undefined ? {} : { repo }),
    ...(repositoryId === undefined
      ? {}
      : { repositoryId: repositoryId as GithubRepositoryId }),
    ...(branch === undefined ? {} : { branch }),
  };
};

const chainCandidates = (
  db: LedgerReader,
  audience: Audience,
  window: Window
) =>
  Effect.gen(function* () {
    const rows = yield* candidateRows(db, audience, window);
    const groups = Map.groupBy(rows, (row) => `${row.event_id} ${row.work_id}`);
    const found = yield* Effect.forEach(
      [...groups.values()],
      (group) =>
        Effect.gen(function* () {
          const [first] = group;
          if (first === undefined) {
            return Option.none<Candidate>();
          }
          const body = yield* openBody(
            audience.orgId,
            first.event_id,
            first.body
          );
          const tickets = yield* Effect.forEach(group, (row) =>
            ticketOf(audience.orgId, row)
          );
          return Option.map(body, (opened) => ({
            eventId: first.event_id,
            workId: first.work_id,
            facts: factsOf(first, opened, tickets.flatMap(Option.toArray)),
          }));
        }),
      { concurrency: "unbounded" }
    );
    return found.flatMap(Option.toArray);
  });

const SLACK_POST = eventFor("messages.message")?.types[0];

export const candidates = (
  db: LedgerReader,
  audience: Audience,
  window: Window
) =>
  Effect.gen(function* () {
    const types = window.types.filter((type) => type !== SLACK_POST);
    const chains =
      types.length === 0
        ? []
        : yield* chainCandidates(db, audience, { ...window, types });
    const slack =
      SLACK_POST !== undefined && window.types.includes(SLACK_POST)
        ? yield* slackCandidates(db, audience, window, SLACK_POST)
        : [];
    return [...chains, ...slack];
  });
