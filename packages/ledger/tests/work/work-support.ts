import { sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { LinkModelLive } from "../../src/links/model/link-model-live";
import { LinkStoreLive } from "../../src/links/store/link-store-live";
import { OrganizationId } from "../../src/schema/ids";
import { EventStoreLive } from "../../src/store/event-store-live";
import { workIdOf } from "../../src/work/ids";
import { WorkDeriverLive } from "../../src/work/store/work-deriver-live";
import { WorkDeriver } from "../../src/work/work-deriver";
import { assertLinks } from "../support/test-links";
import { append, rows, seedSource, withStore } from "../support/test-store";

export const workLayer = withStore(
  Layer.mergeAll(
    EventStoreLive,
    LinkStoreLive,
    WorkDeriverLive.pipe(Layer.provide(LinkModelLive))
  )
);

const SOURCE = "src_work";

export const pr = (n: number) => `github:acme/app/pull/${n}`;
export const ticket = (n: number) => `linear:ENG-${n}`;
export const deploy = (n: number) => `github:acme/app/deployments/${n}`;
export const message = (n: number) => `slack:C1/${n}.000`;

let counter = 0;

const PULL_EVENTS: Readonly<Record<string, string>> = { open: "opened" };

const typeOf = (subject: string, state: unknown) => {
  if (typeof state !== "string") {
    return "work.touched";
  }
  return subject.startsWith("linear:")
    ? "linear.issue.moved"
    : `github.pull_request.${PULL_EVENTS[state] ?? state}`;
};

export interface Place {
  readonly actor?: string;
  readonly at?: string;
  readonly key?: string;
  readonly refs?: readonly { readonly to: string; readonly rel: string }[];
  readonly target?: string;
  readonly text?: string;
  readonly url?: string;
}

export const write = (
  org: string,
  subject: string,
  type: string,
  data: Record<string, unknown> = {},
  source = SOURCE,
  { actor, at, key, refs = [], target, text, url }: Place = {}
) =>
  Effect.gen(function* () {
    yield* seedSource(org, source);
    counter += 1;
    return yield* append(org, {
      sourceId: source,
      mode: "live",
      items: [
        {
          refTier: "asserted",
          basis: "writer",
          ...(target === undefined ? {} : { target }),
          event: {
            type,
            subject,
            title: `touch ${counter}`,
            refs,
            data,
            ...(actor === undefined ? {} : { actor }),
            ...(text === undefined ? {} : { text }),
            ...(url === undefined ? {} : { url }),
            ...(at === undefined ? {} : { occurredAt: at }),
            ...(key === undefined ? {} : { idempotencyKey: key }),
          },
        },
      ],
    });
  });

export const stamp = (
  org: string,
  subject: string,
  data: Record<string, unknown> = {},
  source = SOURCE,
  place: Place = {}
) => write(org, subject, typeOf(subject, data.state), data, source, place);

export const link = (
  org: string,
  from: string,
  to: string,
  rel = "implements",
  tier: "extracted" | "auto" | "inferred" | "rejected" = "extracted"
) =>
  assertLinks(org, [
    {
      from,
      to,
      rel,
      tier,
      ...(tier === "rejected" ? { decidedBy: "per_ana", confidence: 1 } : {}),
    },
  ]);

export const derive = (org: string, after: number) =>
  Effect.flatMap(WorkDeriver, (deriver) =>
    deriver.derive(OrganizationId.make(org), after)
  ).pipe(Effect.orDie);

export const partOf = (org: string) =>
  Effect.map(
    rows<{ subject: string; work_id: string }>(
      sql`select subject, work_id from ledger.work_members where org_id = ${org} and kind = 'part_of' and until_seq is null`
    ),
    (found) => new Map(found.map((row) => [row.subject, row.work_id]))
  );

export const attached = (org: string, subject: string) =>
  rows<{ kind: string; work_id: string }>(
    sql`select kind, work_id from ledger.work_members where org_id = ${org} and subject = ${subject} and kind <> 'part_of' and until_seq is null order by work_id`
  );

export const item = (org: string, id: string) =>
  Effect.map(
    rows<{ state: string; merged_into: string | null }>(
      sql`select state, merged_into from ledger.work_items where org_id = ${org} and id = ${id}`
    ),
    (found) => found[0]
  );

export const lifecycle = (org: string, id: string) =>
  Effect.map(
    rows<{ type: string }>(
      sql`select type from ledger.events where org_id = ${org} and subject = ${`work:${id}`} order by seq`
    ),
    (found) => found.map((row) => row.type.replace("avazal.work.", ""))
  );

export const idOf = (org: string, subject: string) => workIdOf(org, subject);
