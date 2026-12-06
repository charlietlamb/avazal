import { sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { AskDeriver } from "../../src/asks/ask-deriver";
import { AskDeriverLive } from "../../src/asks/store/ask-deriver-live";
import { LinkStoreLive } from "../../src/links/store/link-store-live";
import { OrganizationId } from "../../src/schema/ids";
import { EventStoreLive } from "../../src/store/event-store-live";
import { append, rows, seedSource, withStore } from "../support/test-store";

export const askLayer = withStore(
  Layer.mergeAll(EventStoreLive, LinkStoreLive, AskDeriverLive)
);

const SOURCE = "src_asks";

export interface Posted {
  readonly actor: string;
  readonly at: string;
  readonly data?: Record<string, unknown>;
  readonly key?: string;
  readonly replyTo?: string;
  readonly subject: string;
  readonly text?: string;
  readonly type: string;
}

export const post = (org: string, event: Posted) =>
  Effect.gen(function* () {
    yield* seedSource(org, SOURCE);
    yield* append(org, {
      sourceId: SOURCE,
      mode: "live",
      items: [
        {
          refTier: "verified",
          basis: "writer",
          event: {
            type: event.type,
            subject: event.subject,
            actor: event.actor,
            title: event.subject,
            occurredAt: event.at,
            data: event.data ?? {},
            refs:
              event.replyTo === undefined
                ? []
                : [{ to: event.replyTo, rel: "replies_to" }],
            ...(event.key === undefined ? {} : { idempotencyKey: event.key }),
            ...(event.text === undefined ? {} : { text: event.text }),
          },
        },
      ],
    });
  });

export const deriveAsks = (org: string) =>
  Effect.flatMap(AskDeriver, (deriver) =>
    deriver.derive(OrganizationId.make(org))
  ).pipe(Effect.orDie);

export interface AskRow {
  readonly addressee: string;
  readonly asker: string;
  readonly first_event_id: string;
  readonly id: string;
  readonly kind: string;
  readonly last_event_id: string;
  readonly open: boolean;
  readonly root: string;
}

export const asksOf = (org: string) =>
  rows<AskRow>(
    sql`select id, root, addressee, asker, kind, first_event_id, last_event_id, until_seq is null as open
      from ledger.asks where org_id = ${org} order by seq, addressee`
  );

export const eventIdOf = (org: string, subject: string, type: string) =>
  Effect.map(
    rows<{ id: string }>(
      sql`select id from ledger.events where org_id = ${org} and subject = ${subject} and type = ${type} order by seq`
    ),
    (found) => found.map((row) => row.id)
  );
