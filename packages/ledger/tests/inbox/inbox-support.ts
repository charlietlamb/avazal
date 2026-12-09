import { sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { InboxStore } from "../../src/inbox/inbox-store";
import { InboxStoreLive } from "../../src/inbox/store/inbox-store-live";
import { LinkModelLive } from "../../src/links/model/link-model-live";
import { LinkStoreLive } from "../../src/links/store/link-store-live";
import { AskId, OrganizationId, PersonId } from "../../src/schema/ids";
import type { AskKind, AskReason, Stage } from "../../src/schema/inbox";
import { EventStoreLive } from "../../src/store/event-store-live";
import { Viewer } from "../../src/store/viewer";
import { WorkDeriverLive } from "../../src/work/store/work-deriver-live";
import {
  atNextSeq,
  createdIds,
  seedSource,
  withStore,
} from "../support/test-store";
import { write } from "../work/work-support";

export const inboxServices = Layer.mergeAll(
  InboxStoreLive,
  EventStoreLive,
  LinkStoreLive,
  WorkDeriverLive.pipe(Layer.provide(LinkModelLive))
);

export const inboxLayerWith = (config: Record<string, string> = {}) =>
  withStore(inboxServices, config);

export const inboxLayer = inboxLayerWith();

const SLACK = "src_slack";

export const CHARLIE = "slack:user:T1:UCHARLIE";
export const DAN = "slack:user:T1:UDAN";
export const MAYA = "slack:user:T1:UMAYA";

export const personOf = (actor: string) =>
  PersonId.make(`per_${actor.split(":U")[1]?.toLowerCase()}`);

export const askId = (n: number) =>
  AskId.make(`ask_${String(n).padStart(26, "0")}`);

export const join = (org: string, actor: string, person = personOf(actor)) =>
  atNextSeq(org, (seq) => [
    sql`insert into ledger.identities (org_id, actor, person_id, tier, confidence, applied, seq) values (${org}, ${actor}, ${person}, 'verified', 1, true, ${seq})`,
  ]);

export interface Said {
  readonly at?: string;
  readonly image?: string;
  readonly name?: string;
  readonly text?: string;
  readonly url?: string;
}

export const post = (
  org: string,
  subject: string,
  actor = MAYA,
  { at, image, name, text, url }: Said = {}
) =>
  Effect.gen(function* () {
    yield* seedSource(org, SLACK, "slack");
    const written = yield* write(
      org,
      subject,
      "slack.message.posted",
      {
        channelName: "support",
        teamId: "T1",
        files: [{ name: "export.csv", link: "https://files.test/export.csv" }],
        ...(name === undefined ? {} : { actorName: name }),
        ...(image === undefined ? {} : { actorImage: image }),
      },
      SLACK,
      {
        actor,
        ...(at === undefined ? {} : { at }),
        ...(text === undefined ? {} : { text }),
        ...(url === undefined ? {} : { url }),
      }
    );
    return createdIds(written)[0] ?? "";
  });

export interface AskRow {
  readonly addressee?: string;
  readonly asker?: string;
  readonly event: string;
  readonly id: AskId;
  readonly kind?: AskKind;
  readonly reason?: AskReason;
  readonly root: string;
}

export const ask = (org: string, row: AskRow) =>
  atNextSeq(org, (seq) => [
    sql`update ledger.asks set until_seq = ${seq} where org_id = ${org} and id = ${row.id} and until_seq is null`,
    sql`insert into ledger.asks (org_id, id, root, addressee, asker, kind, reason, first_event_id, last_event_id, last_asked_at, seq)
      select ${org}, ${row.id}, ${row.root}, ${row.addressee ?? CHARLIE}, ${row.asker ?? MAYA}, ${row.kind ?? "reply"},
        ${row.reason ?? "mention"}, ${row.event}, ${row.event}, e.occurred_at, ${seq}
      from ledger.events e where e.org_id = ${org} and e.id = ${row.event}`,
  ]);

export const label = (
  org: string,
  event: string,
  question: "answers" | "withdraws" | "requestsWork",
  p: number,
  subject?: AskId,
  version = "00"
) =>
  atNextSeq(org, (seq) => [
    sql`insert into ledger.ask_labels (org_id, event_id, question, version_hash, p, subject_ask_id, model, policy_version, seq)
      values (${org}, ${event}, ${question}, decode(${version}, 'hex'), ${p}, ${subject ?? null}, 'fake', 'v1', ${seq})`,
  ]);

export const inbox = <A, E>(
  org: string,
  actor: string,
  call: (store: typeof InboxStore.Service) => Effect.Effect<A, E, Viewer>
) =>
  Effect.flatMap(InboxStore, call).pipe(
    Effect.provideService(Viewer, {
      orgId: OrganizationId.make(org),
      principal: personOf(actor),
      person: personOf(actor),
    })
  );

export const group = (org: string, actor: string, stage: Stage) =>
  inbox(org, actor, (store) =>
    Effect.map(store.list({ group: stage, limit: 25 }), ({ items }) => items)
  ).pipe(Effect.orDie);

export const counts = (org: string, actor: string) =>
  inbox(org, actor, (store) => store.counts).pipe(Effect.orDie);
