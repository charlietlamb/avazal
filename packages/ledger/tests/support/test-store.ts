import { CryptoMemoryLive } from "@avazal/crypto/layers";
import { type SQL, sql } from "drizzle-orm";
import { ConfigProvider, Effect, Layer, Schema } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { SearchQuery } from "../../src/schema/events-search";
import { TailQuery } from "../../src/schema/events-tail";
import { OrganizationId } from "../../src/schema/ids";
import { TimelineQuery } from "../../src/schema/timeline-get";
import { WorkQuery } from "../../src/schema/work-get";
import { WorkListQuery } from "../../src/schema/work-list";
import { AppendRequest } from "../../src/store/append-request";
import { EventStore } from "../../src/store/event-store";
import {
  EventStoreLive,
  makeEventStore,
} from "../../src/store/event-store-live";
import { Viewer } from "../../src/store/viewer";
import { seqWrite } from "../../src/store/watermark";
import { live, type note } from "./notes";
import { ScriptedListener } from "./scripted-listener";
import { TestLedger } from "./test-ledger";

export const withStore = <A, E, R>(
  store: Layer.Layer<A, E, R>,
  config: Record<string, string> = {}
) =>
  store.pipe(
    Layer.provideMerge(CryptoMemoryLive),
    Layer.provideMerge(TestLedger),
    Layer.provide(
      Layer.setConfigProvider(
        ConfigProvider.fromMap(
          new Map([
            ["LEDGER_CURSOR_KEY", "test-cursor-key"],
            ...Object.entries(config),
          ])
        ).pipe(ConfigProvider.orElse(() => ConfigProvider.fromEnv()))
      )
    )
  );

export const storeLayer = (searchBoxMs?: number) =>
  withStore(
    searchBoxMs === undefined ? EventStoreLive : makeEventStore(searchBoxMs)
  );

export const scriptedStoreLayer = withStore(
  EventStoreLive.pipe(Layer.provideMerge(ScriptedListener))
);

const withDb = <A>(run: (db: typeof LedgerDatabase.Service) => Promise<A>) =>
  Effect.flatMap(LedgerDatabase, (db) => Effect.promise(() => run(db)));

export const execute = (query: SQL) => withDb((db) => db.execute(query));

export const rows = <A>(query: SQL) =>
  Effect.map(execute(query), (result) => result.rows as A[]);

export const seedSource = (org: string, source: string, kind = "generic") =>
  execute(
    sql`insert into ledger.sources (org_id, id, kind, name, created_by, granted_at, created_at) values (${org}, ${source}, ${kind}, ${source}, 'test', now(), now()) on conflict do nothing`
  );

export const setSourceEnabled = (
  org: string,
  source: string,
  enabled: boolean
) =>
  execute(
    sql`update ledger.sources set enabled = ${enabled} where org_id = ${org} and id = ${source}`
  );

export const atNextSeq = (org: string, write: (seq: SQL) => readonly SQL[]) =>
  withDb((db) =>
    seqWrite(db, org, async (tx) => {
      const { rows: taken } = await tx.execute(
        sql`select nextval('ledger.seq')::int as seq`
      );
      const seq = Number(taken[0]?.seq);
      for (const statement of write(sql.raw(String(seq)))) {
        await tx.execute(statement);
      }
      return { seq, result: seq };
    })
  );

export const asViewer = (org: string) =>
  Effect.provideService(Viewer, {
    orgId: OrganizationId.make(org),
    principal: `per_${org}`,
  });

type Store = typeof EventStore.Service;

const viaStore =
  <A, I, B, E>(
    schema: Schema.Schema<A, I>,
    call: (store: Store, input: A) => Effect.Effect<B, E, Viewer>
  ) =>
  (org: string, input: I) =>
    Effect.flatMap(EventStore, (store) =>
      Effect.flatMap(
        Effect.orDie(Schema.decodeUnknown(schema)(input)),
        (decoded) => call(store, decoded)
      )
    ).pipe(asViewer(org));

export const append = (
  org: string,
  request: Schema.Schema.Encoded<typeof AppendRequest>
) =>
  viaStore(AppendRequest, (store, decoded) =>
    store.append(OrganizationId.make(org), decoded)
  )(org, request).pipe(Effect.orDie);

export const trySearch = viaStore(SearchQuery, (store, q) => store.search(q));

export const search = (
  org: string,
  query: Schema.Schema.Encoded<typeof SearchQuery>
) => Effect.orDie(trySearch(org, query));

export const tailAfter = (
  org: string,
  query: Schema.Schema.Encoded<typeof TailQuery>
) =>
  viaStore(TailQuery, (store, q) =>
    store.tailAfter(q.afterSeq, q.limit, q.format, q)
  )(org, query).pipe(Effect.orDie);

export const timeline = viaStore(TimelineQuery, (store, q) =>
  store.timeline(q)
);

export const workList = viaStore(WorkListQuery, (store, q) =>
  store.workList(q)
);

export const work = (
  org: string,
  ref: string,
  format?: typeof WorkQuery.Encoded.format,
  skip?: number
) =>
  viaStore(WorkQuery, (store, q) => store.work(q))(org, { ref, format, skip });

export const createdIds = (
  items: ReadonlyArray<{ _tag: string; event?: { id: string } }>
) => items.flatMap((item) => (item.event ? [item.event.id] : []));

export const seedNotes = (
  org: string,
  source: string,
  notes: readonly ReturnType<typeof note>[]
) =>
  Effect.forEach(
    Array.from({ length: Math.ceil(notes.length / 100) }, (_, page) =>
      notes.slice(page * 100, page * 100 + 100)
    ),
    (items) => append(org, live(source, items)),
    { concurrency: 4 }
  ).pipe(Effect.map((pages) => pages.flatMap(createdIds)));
