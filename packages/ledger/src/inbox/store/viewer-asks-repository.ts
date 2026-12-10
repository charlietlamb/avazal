import { type SQL, sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { isLinearIntegrationIssue } from "../../asks/cues/ask-cues";
import { isAgentActor } from "../../schema/agent-actor";
import { ActorKey } from "../../schema/envelope";
import { AskId, PersonId } from "../../schema/ids";
import { AskKind, AskReason } from "../../schema/inbox";
import { statedImage, statedName } from "../../schema/stated-name";
import { StoredSourceKind } from "../../sources/source-kind";
import {
  bareEventColumns,
  EventRow,
  Nullable,
} from "../../store/event-columns";
import { type OpenedEvent, openRows } from "../../store/event-reader";
import type { LedgerReader } from "../../store/ledger-db";
import { personActors } from "../../store/person-actors";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { appliedIdentity, liveAt, probe } from "../../store/visible";
import type { WorkScope } from "../../store/work-repository";
import type { OpenAsk } from "../facts";
import { placeOf } from "../place";
import { askTitle, mentionedActors } from "./ask-title";
import { linkedAccounts, linkedNames } from "./linked-names-repository";
import { type StatedNames, statedNames } from "./stated-names-repository";

const AskRow = Schema.Struct({
  ...EventRow.fields,
  ask_id: AskId,
  root: Schema.String,
  first_event_id: Schema.String,
  addressee: ActorKey,
  asker: ActorKey,
  asker_person: Nullable(PersonId),
  addressee_person: Nullable(PersonId),
  kind: AskKind,
  reason: AskReason,
  source_kind: Schema.String,
});
type AskRow = typeof AskRow.Type;

export type AskFilter =
  | { readonly since: Date; readonly limit: number }
  | { readonly asks: readonly string[] }
  | { readonly roots: readonly string[]; readonly limit: number };

export interface ViewerAsk {
  readonly ask: OpenAsk;
  readonly firstEventId: string;
  readonly root: string;
}

export interface Drafted {
  readonly asks: readonly ViewerAsk[];
  readonly named: ReturnType<typeof namedAsks>;
}

const narrowed = (filter: AskFilter): SQL => {
  if ("asks" in filter) {
    return sql`a.id = any(${textArray(filter.asks)})`;
  }
  if ("roots" in filter) {
    return sql`a.root = any(${textArray(filter.roots)})`;
  }
  return sql`a.last_asked_at >= ${filter.since.toISOString()}::timestamptz`;
};

const capOf = (filter: AskFilter) =>
  "asks" in filter ? filter.asks.length : filter.limit;

const personOf = (actor: SQL, asOfSeq: number) => sql`(
  select i.person_id from ledger.identities i
  where i.org_id = a.org_id and i.actor = ${actor} and ${appliedIdentity(asOfSeq)} limit 1
)`;

const actorOf = (
  actor: ActorKey,
  person: PersonId | undefined,
  name: string | undefined
) => ({
  actor,
  ...(person === undefined ? {} : { person }),
  ...(name === undefined ? {} : { name }),
});

interface OpenedAsk extends OpenedEvent {
  readonly row: AskRow;
}

const openAsks = (rows: readonly AskRow[]) =>
  Effect.map(openRows(rows, "concise"), (opened) =>
    opened.flatMap((maybe, index) => {
      const row = rows[index];
      return row === undefined
        ? []
        : Option.toArray(
            Option.map(maybe, (event): OpenedAsk => ({ ...event, row }))
          );
    })
  );

const eligibleAsker = ({ row, event, body }: OpenedAsk) =>
  !isAgentActor(row.asker, statedName(body.data)) ||
  (row.reason === "issue" &&
    isLinearIntegrationIssue(event.type, row.asker, row.source_kind));

const unnamed = ({ row, body }: OpenedAsk) => {
  const linked = (actor: string) =>
    (actor === row.addressee && row.addressee_person !== undefined) ||
    (actor === row.asker && row.asker_person !== undefined);
  return [
    row.addressee,
    ...(statedName(body.data) === undefined ? [row.asker] : []),
    ...(row.source_kind === "slack" ? mentionedActors(body) : []),
  ].filter((actor) => !linked(actor));
};

const personsOf = (rows: readonly AskRow[]) => [
  ...new Set(
    rows.flatMap((row) => [
      ...(row.asker_person ? [row.asker_person] : []),
      ...(row.addressee_person ? [row.addressee_person] : []),
    ])
  ),
];

const askOf =
  (stated: StatedNames, linked: StatedNames) =>
  ({ row, event, body }: OpenedAsk): ViewerAsk => {
    const nameOf = (actor: string) => linked.get(actor) ?? stated.get(actor);
    const image = statedImage(body.data);
    const source = Schema.decodeSync(StoredSourceKind)(row.source_kind);
    const priorityNumber = body.data?.priorityNumber;
    const asked =
      row.reason === "issue" && typeof priorityNumber === "number"
        ? { ...event, data: { priorityNumber } }
        : event;
    return {
      root: row.root,
      firstEventId: row.first_event_id,
      ask: {
        id: row.ask_id,
        kind: row.kind,
        reason: row.reason,
        addressee: actorOf(
          row.addressee,
          row.addressee_person,
          nameOf(row.addressee)
        ),
        asker: {
          ...actorOf(
            row.asker,
            row.asker_person,
            linked.get(row.asker) ??
              statedName(body.data) ??
              stated.get(row.asker)
          ),
          ...(image === undefined ? {} : { image }),
        },
        event: asked,
        title: askTitle(source, body, row.addressee, nameOf),
        place: placeOf(source, row.subject, body.data),
        ...(body.url === undefined ? {} : { openUrl: body.url }),
      },
    };
  };

const askRows = (
  db: LedgerReader,
  scope: WorkScope,
  addressed: SQL,
  filter: AskFilter
) => {
  const { orgId, asOfSeq } = scope;
  return select(
    db,
    AskRow,
    sql`with a as materialized (
        select a.* from (
          select a.* from ledger.asks a
          where a.org_id = ${orgId} and ${liveAt("a", asOfSeq)} and ${addressed}
            and ${narrowed(filter)}
          order by a.last_asked_at desc, a.id offset 0
        ) a
        where ${probe.visibleEvent(scope, asOfSeq, sql`a.last_event_id`)}
        order by a.last_asked_at desc, a.id limit ${capOf(filter)}
      )
      select ${bareEventColumns(asOfSeq)}, a.id as ask_id, a.root, a.first_event_id, a.addressee, a.asker,
        ${personOf(sql`a.asker`, asOfSeq)} as asker_person,
        ${personOf(sql`a.addressee`, asOfSeq)} as addressee_person,
        a.kind, a.reason, s.kind as source_kind
      from a
      join ledger.events e on e.org_id = a.org_id and e.id = a.last_event_id
      join ledger.sources s on s.org_id = e.org_id and s.id = e.source_id
      order by a.last_asked_at desc, a.id`
  ).pipe(
    Effect.flatMap(openAsks),
    Effect.map((allOpened): Drafted => {
      const opened = allOpened.filter(eligibleAsker);
      return {
        asks: opened.map(askOf(new Map(), new Map())),
        named: namedAsks(db, scope, opened),
      };
    })
  );
};

const namedAsks = (
  db: LedgerReader,
  scope: WorkScope,
  opened: readonly OpenedAsk[]
) =>
  Effect.flatMap(
    linkedAccounts(db, scope, personsOf(opened.map(({ row }) => row))),
    (accounts) => {
      const actors = [
        ...opened.flatMap(unnamed),
        ...accounts.map(({ actor }) => actor),
      ];
      return Effect.map(
        statedNames(db, scope, [...new Set(actors)]),
        (stated) =>
          new Map(
            opened
              .map(askOf(stated, linkedNames(accounts, stated)))
              .map(({ ask }) => [ask.id, ask])
          ) as ReadonlyMap<AskId, OpenAsk>
      );
    }
  );

export const viewerAsks = (
  db: LedgerReader,
  scope: WorkScope,
  person: PersonId,
  filter: AskFilter
) =>
  askRows(
    db,
    scope,
    sql`a.addressee in (${personActors(scope.orgId, person, scope.asOfSeq)})`,
    filter
  );

export const chainAsks = (
  db: LedgerReader,
  scope: WorkScope,
  roots: readonly string[],
  limit: number
) => askRows(db, scope, sql`true`, { roots, limit });

export const asksWithIds = (
  db: LedgerReader,
  scope: WorkScope,
  asks: readonly string[]
) => askRows(db, scope, sql`true`, { asks });
