import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { Duration, Effect, Schedule } from "effect";
import type { LedgerDatabase } from "../../../src/db/ledger-database";
import { signLinear } from "../../../src/intake/schemes/linear";
import { signedGithub } from "../../support/test-github";
import {
  envelope,
  signedSlack,
  type Workspace,
} from "../../support/test-slack";
import { rows } from "../../support/test-store";
import { accounts, actorOf } from "../harness/actors";
import type { ThreadLink, Transport } from "../harness/transport";
import { post } from "./post";
import type { StackApi } from "./stack-api";

export interface StackDoors {
  readonly github: { readonly source: string; readonly secret: string };
  readonly ledgerUrl: string;
  readonly linearSecret: string;
  readonly serverUrl: string;
  readonly slack: { readonly secret: string; readonly workspace: Workspace };
}

const encoder = new TextEncoder();

const send = (
  url: string,
  body: Uint8Array,
  headers: Readonly<Record<string, string>>
) =>
  Effect.tryPromise(() => post(url, body, { ...headers })).pipe(
    Effect.filterOrFail(
      (response) => response.ok,
      (response) => new Error(`${url} answered ${response.status}`)
    ),
    Effect.retry({ times: 3 }),
    Effect.asVoid,
    Effect.orDie
  );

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

const idle = (
  check: Effect.Effect<number, unknown, LedgerDatabase>,
  every: Duration.DurationInput
) =>
  check.pipe(
    Effect.filterOrFail((busyCount) => busyCount === 0),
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
    const quiet = Effect.provide(idle(busy(orgId), "2 seconds"), context);
    const landed = Effect.provide(idle(intake(orgId), "100 millis"), context);
    const deliver = (
      url: string,
      body: Uint8Array,
      headers: Readonly<Record<string, string>>
    ) => Effect.zipRight(send(url, body, headers), landed);
    const me = yield* api.me;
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
            ? Effect.forEach(accounts, (account) =>
                api.call("people.link", {
                  actor: actorOf(doors.slack.workspace, who, account),
                  personId: me,
                })
              )
            : Effect.dieMessage(`the stack only knows the viewer, not ${who}`)
        ).pipe(Effect.asVoid),
      decide: ({ from, to, rel, tier }) =>
        api
          .call("links.decide", {
            from,
            to,
            rel,
            decision: tier === "confirmed" ? "confirm" : "reject",
          })
          .pipe(Effect.asVoid),
      links: (ask) =>
        Effect.gen(function* () {
          const detail = (yield* api.call("inbox.get", { ask })) as {
            readonly thread: readonly { readonly id: string }[];
          };
          const found = yield* Effect.forEach(detail.thread, ({ id }) =>
            api.call("links.list", { event: id })
          );
          return found.flatMap(
            (page) => (page as { readonly items: ThreadLink[] }).items
          );
        }),
      settle: quiet,
    } satisfies Transport;
  });
