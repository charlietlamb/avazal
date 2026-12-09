import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { Duration, Effect, Schedule, Schema } from "effect";
import { LedgerDatabase } from "../../../src/db/ledger-database";
import { signLinear } from "../../../src/intake/schemes/linear";
import { appendIdentities } from "../../../src/links/store/identity-repository";
import { IdentityAssertion } from "../../../src/schema/identity";
import { sweepTables } from "../../../src/sweeper/sweep-job";
import { signedGithub } from "../../support/test-github";
import {
  envelope,
  signedSlack,
  type Workspace,
} from "../../support/test-slack";
import { execute, rows } from "../../support/test-store";
import { accounts, actorOf } from "../harness/actors";
import type { Transport } from "../harness/transport";
import { send } from "./post";
import type { StackApi } from "./stack-api";

export interface StackDoors {
  readonly github: { readonly source: string; readonly secret: string };
  readonly ledgerUrl: string;
  readonly linearSecret: string;
  readonly serverUrl: string;
  readonly slack: { readonly secret: string; readonly workspace: Workspace };
}

const encoder = new TextEncoder();

const DECISIONS = {
  confirmed: "confirm",
  rejected: "reject",
  retract: "undo",
} as const;

const Detail = Schema.Struct({
  thread: Schema.Array(Schema.Struct({ id: Schema.String })),
});

const Links = Schema.Struct({
  items: Schema.Array(
    Schema.Struct({
      from: Schema.String,
      rel: Schema.String,
      tier: Schema.String,
      to: Schema.String,
    })
  ),
});

const count = (query: ReturnType<typeof sql>) =>
  Effect.map(rows<{ busy: number }>(query), ([row]) => Number(row?.busy ?? 0));

const intake = (orgId: string) =>
  count(
    sql`select count(*) as busy from ledger.deliveries where org_id = ${orgId} and state in ('pending', 'leased')`
  );

const busy = (orgId: string) =>
  count(
    sql`select (select count(*) from ledger.deliveries where org_id = ${orgId} and state in ('pending', 'leased'))
      + (select count(*) from ledger.link_jobs where org_id = ${orgId} and state in ('pending', 'leased'))
      + (select count(*) from ledger.ask_jobs where org_id = ${orgId} and state in ('pending', 'leased')) as busy`
  );

const wakeLinks = (orgId: string) =>
  Effect.zipRight(
    execute(
      sql`update ledger.link_jobs set due_at = now()
        where org_id = ${orgId} and state = 'pending' and attempts = 0 and due_at > now()`
    ),
    execute(sql`select pg_notify(${sweepTables.link_jobs.channel}, ${orgId})`)
  );

const idle = (
  check: Effect.Effect<number, unknown, LedgerDatabase>,
  every: Duration.DurationInput
) =>
  check.pipe(
    Effect.filterOrFail(
      (busyCount) => busyCount === 0,
      (busyCount) => new Error(`Scenario still has ${busyCount} pending jobs`)
    ),
    Effect.retry(
      Schedule.spaced(every).pipe(Schedule.upTo(Duration.minutes(4)))
    ),
    Effect.asVoid,
    Effect.orDie
  );

export const stackTransport = (
  orgId: string,
  doors: StackDoors,
  api: StackApi
) =>
  Effect.gen(function* () {
    const context = yield* Effect.context<LedgerDatabase>();
    const quiet = Effect.provide(
      idle(Effect.zipRight(wakeLinks(orgId), busy(orgId)), "2 seconds"),
      context
    );
    const landed = Effect.provide(idle(intake(orgId), "100 millis"), context);
    const deliver = (...args: Parameters<typeof send>) =>
      Effect.zipRight(send(...args), landed);
    const me = yield* api.me;
    const db = yield* LedgerDatabase;
    return {
      slack: (event) => {
        const now = Date.now();
        const signed = signedSlack(
          envelope(
            doors.slack.workspace,
            event,
            `Ev${randomUUID()}`,
            Math.floor(now / 1000)
          ),
          now,
          {},
          doors.slack.secret
        );
        return deliver(
          `${doors.serverUrl}/webhooks/slack/events`,
          signed.body,
          signed.headers
        );
      },
      github: (event, body, guid) => {
        const signed = signedGithub(event, body, guid, doors.github.secret);
        return deliver(
          `${doors.ledgerUrl}/webhooks/in/${doors.github.source}`,
          signed.body,
          signed.headers
        );
      },
      linear: (body, delivery) => {
        const bytes = encoder.encode(JSON.stringify(body));
        return deliver(`${doors.ledgerUrl}/linear/events`, bytes, {
          "linear-delivery": delivery,
          "linear-signature": signLinear(doors.linearSecret, bytes),
        });
      },
      confirm: (members) =>
        Effect.forEach(members, (who) =>
          who === "charlie"
            ? Effect.promise(() =>
                appendIdentities(
                  db,
                  orgId,
                  accounts.map((account) =>
                    Schema.decodeSync(IdentityAssertion)({
                      op: "assert",
                      method: "admin",
                      actor: actorOf(doors.slack.workspace, who, account),
                      personId: me,
                      tier: "confirmed",
                      confidence: 1,
                      decidedBy: me,
                    })
                  )
                )
              )
            : Effect.dieMessage(`the stack only knows the viewer, not ${who}`)
        ).pipe(Effect.asVoid),
      decide: ({ from, to, rel, tier, op }) =>
        api
          .call("links.decide", {
            from,
            to,
            rel,
            decision: DECISIONS[op ?? tier],
          })
          .pipe(Effect.asVoid),
      links: (ask) =>
        Effect.gen(function* () {
          const detail = yield* api.read("inbox.get", { ask }, Detail);
          const found = yield* Effect.forEach(detail.thread, ({ id }) =>
            api.read("links.list", { event: id }, Links)
          );
          return found.flatMap((page) => page.items);
        }),
      settle: quiet,
    } satisfies Transport;
  });
