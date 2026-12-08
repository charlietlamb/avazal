import { expect } from "bun:test";
import { Listener } from "@avazal/db-client/listener";
import { it } from "@avazal/testing/effect-test";
import { HttpApp, HttpRouter } from "@effect/platform";
import { sql } from "drizzle-orm";
import { Clock, Deferred, Effect, Layer, Schedule } from "effect";
import { MapJob } from "../../src/intake/map-job";
import { DELIVERY_CHANNEL } from "../../src/intake/store/delivery-repository";
import type { SlackDoor } from "../../src/sources/slack/door/slack-door";
import { slackEventsRoute } from "../../src/sources/slack/door/slack-events-route";
import { SHARED_EVENTS_PATH } from "../../src/sources/slack/slack-scopes";
import { TAIL_CHANNEL } from "../../src/store/watermark";
import { FireDispatch } from "../../src/triggers/fire-dispatch";
import { SemanticTriggerOff } from "../../src/triggers/semantic-trigger";
import { FireDispatchLive } from "../../src/triggers/store/fire-dispatch-live";
import { FIRES_CHANNEL } from "../../src/triggers/store/fires-repository";
import { TriggerMatcher } from "../../src/triggers/trigger-matcher";
import { postAsBot } from "../support/slack-fake";
import {
  chooseChannel,
  envelope,
  fake,
  installWorkspace,
  message,
  signedSlack,
  slackChannel,
  slackTs,
  uniqueId,
} from "../support/test-slack";
import { execute, rows } from "../support/test-store";
import {
  arm,
  mentioning,
  OWNER_USER,
  senderLayer,
  triggerLayer,
} from "./trigger-support";

const layer = FireDispatchLive.pipe(
  Layer.provide(Layer.merge(senderLayer, SemanticTriggerOff)),
  Layer.provideMerge(triggerLayer)
);

const fixture = (differentDmWorkspace = false) =>
  Effect.gen(function* () {
    const org = uniqueId("org_slack_workers_");
    const teamId = uniqueId("T");
    const slackUserId = uniqueId("U");
    const bot = uniqueId("UBOT");
    if (!differentDmWorkspace) {
      yield* installWorkspace(org, { teamId, bot });
    }
    const workspace = yield* installWorkspace(org, {
      teamId,
      userId: OWNER_USER,
      slackUserId,
    });
    const recipient = differentDmWorkspace
      ? yield* installWorkspace(org, {
          userId: OWNER_USER,
          teamId: uniqueId("T"),
          slackUserId: uniqueId("U"),
        })
      : workspace;
    if (differentDmWorkspace) {
      yield* installWorkspace(org, { teamId: recipient.teamId, bot });
    }
    const source = uniqueId("C");
    const broadcast = uniqueId("C");
    slackChannel(broadcast, { members: [bot] });
    yield* chooseChannel(workspace, source, { name: "shipped" });
    const now = yield* Clock.currentTimeMillis;
    const armAt = (n: number, note: object = {}) =>
      arm(org, {
        n,
        since: new Date(Number(slackTs(now, 0)) * 1000 - 1000).toISOString(),
        note: {
          name: "DM me on shipped",
          prompt: "Notify me whenever an update comes in on shipped.",
          ...note,
          when: {
            sources: [
              {
                _tag: "Message",
                events: { _tag: "Any" },
                conditions: [
                  { fieldId: "where", op: { _tag: "Is", values: [source] } },
                ],
              },
            ],
          },
        },
      });
    const handler = HttpApp.toWebHandlerRuntime(
      yield* Effect.runtime<SlackDoor>()
    )(
      HttpRouter.empty.pipe(
        HttpRouter.post(SHARED_EVENTS_PATH, slackEventsRoute)
      )
    );
    const send = (
      index: number,
      text: string,
      extra: Record<string, unknown> = {},
      id = uniqueId("Ev"),
      retry?: number,
      secret?: string
    ) => {
      const callback = signedSlack(
        envelope(
          workspace,
          message(source, slackTs(now, index), text, extra),
          id,
          Math.floor(now / 1000)
        ),
        now,
        retry === undefined ? {} : { "x-slack-retry-num": String(retry) },
        secret
      );
      return Effect.promise(async () => {
        const response = await handler(
          new Request(`http://ledger.test${SHARED_EVENTS_PATH}`, {
            method: "POST",
            ...callback,
          })
        );
        return response.status;
      });
    };
    return {
      armAt,
      broadcast,
      now,
      org,
      send,
      slackUserId: recipient.slackUserId,
      source,
      teamId,
    };
  });

const workers = Effect.gen(function* () {
  yield* Effect.forkScoped((yield* MapJob).run);
  yield* Effect.forkScoped((yield* TriggerMatcher).run);
  yield* Effect.forkScoped((yield* FireDispatch).run);
});

const observe = (org: string) =>
  Effect.gen(function* () {
    const stages: Record<string, number> = {};
    const listener = yield* Listener;
    yield* listener.listen({
      channels: [DELIVERY_CHANNEL, TAIL_CHANNEL, FIRES_CHANNEL],
      onNotification: (channel, payload) => {
        if (payload === org) {
          stages[channel] = performance.now();
        }
      },
      onReconnect: Effect.void,
    });
    return stages;
  });

const waitFor = <A, E, R>(
  read: Effect.Effect<A, E, R>,
  until: (value: A) => boolean
) =>
  read.pipe(
    Effect.repeat({ until, schedule: Schedule.spaced("5 millis") }),
    Effect.timeout("5 seconds")
  );

const withHandler = (
  method: string,
  handler: NonNullable<ReturnType<typeof fake.handlers.get>>
) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      const previous = fake.handlers.get(method);
      fake.handlers.set(method, handler);
      return previous;
    }),
    (previous) =>
      Effect.sync(() => {
        if (previous === undefined) {
          fake.handlers.delete(method);
        } else {
          fake.handlers.set(method, previous);
        }
      })
  );

const deliveredTo = (channel: string) =>
  fake.calls.filter(
    ({ method, params }) =>
      method === "chat.postMessage" && params.get("channel") === channel
  );

const fireRows = (org: string) =>
  rows<{ cause: string; destination: string; outcome: string | null }>(
    sql`select cause, destination, outcome from ledger.fires where org_id = ${org} order by created_at, id`
  );

it.live(layer)("autonomous Slack trigger workers", (test) => {
  test.effect(
    "times a cold post, warm reply and a distinct sparse reply despite redelivery",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const { armAt, org, send, now, slackUserId, source, teamId } =
            yield* fixture();
          yield* armAt(1);
          const stages = yield* observe(org);
          const author = uniqueId("U");
          yield* withHandler("users.info", ({ params }) =>
            params.get("user") === author
              ? Effect.as(Effect.sleep("250 millis"), {
                  body: {
                    ok: true,
                    user: { profile: { display_name: "Taylor" } },
                  },
                })
              : { body: { ok: false, error: "user_not_found" } }
          );
          yield* workers;
          const invalid = yield* send(
            1,
            "Do not record",
            {},
            undefined,
            undefined,
            "invalid"
          );
          expect(invalid).toBe(401);
          const id = uniqueId("Ev");
          for (const index of [2, 3, 4]) {
            const start = performance.now();
            const startEpoch = yield* Clock.currentTimeMillis;
            const text = index === 4 ? "" : "Deploy completed";
            const extra = {
              user: author,
              ...(index === 2 ? {} : { thread_ts: slackTs(now, 1) }),
            };
            const response = yield* send(
              index,
              text,
              extra,
              index === 3 ? id : undefined
            );
            const ack = performance.now();
            expect(response).toBe(202);
            yield* waitFor(
              fireRows(org),
              (fires) =>
                fires.filter((fire) => fire.outcome === "sent").length ===
                index - 1
            );
            const dms = deliveredTo(slackUserId);
            expect(dms).toHaveLength(index - 1);
            const dm = dms.at(-1);
            expect(dm?.params.get("parse")).toBe("none");
            expect(dm?.params.get("text")).toBe(
              [
                index === 2
                  ? "Taylor posted in #shipped"
                  : "Taylor replied in #shipped",
                ...(text === "" ? [] : [`> ${text}`]),
                `<https://slack.com/app_redirect?team=${teamId}&channel=${source}&message_ts=${slackTs(now, index)}|Open in Slack>`,
              ].join("\n")
            );
            console.log(
              "slack stages",
              index,
              (dm?.at ?? 0) - startEpoch,
              Object.fromEntries(
                Object.entries({ ack, ...stages }).map(([key, at]) => [
                  key,
                  Math.round(at - start),
                ])
              )
            );
            if (index === 3) {
              expect(yield* send(index, text, extra, id, 1)).toBe(202);
            }
          }
          expect(
            yield* rows(
              sql`select id from ledger.deliveries where org_id = ${org}`
            )
          ).toHaveLength(3);
          expect(yield* fireRows(org)).toHaveLength(3);
        })
      )
  );

  test.effect("times an owner DM while a previous broadcast is in flight", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const { armAt, broadcast, org, send, slackUserId } = yield* fixture();
        yield* armAt(1, mentioning([{ id: broadcast, name: "broadcast" }]));
        yield* armAt(2);
        const entered = yield* Deferred.make<void>();
        const release = yield* Deferred.make<void>();
        yield* withHandler("chat.postMessage", (call) =>
          call.params.get("channel") === broadcast
            ? Deferred.succeed(entered, undefined).pipe(
                Effect.zipRight(Deferred.await(release)),
                Effect.as(postAsBot(call))
              )
            : postAsBot(call)
        );
        yield* workers;
        yield* send(1, "First");
        yield* Deferred.await(entered).pipe(Effect.timeout("5 seconds"));
        const start = performance.now();
        yield* send(2, "Second");
        yield* waitFor(
          Effect.sync(() => deliveredTo(slackUserId)),
          (calls) => calls.length === 2
        );
        console.log("slack competing send ms", performance.now() - start);
        const posts = deliveredTo(broadcast);
        expect(posts).toHaveLength(1);
        expect(posts[0]?.params.get("parse")).toBeNull();
        expect(posts[0]?.params.get("text")).toStartWith(
          `Slack message posted\n> Tell <#${broadcast}> it's live.\n<https://slack.com/app_redirect?`
        );
        expect(posts[0]?.params.get("text")).not.toContain("First");
        expect(yield* Deferred.isDone(release)).toBe(false);
        expect(
          (yield* fireRows(org)).filter(
            ({ destination }) => destination === broadcast
          )
        ).toEqual([
          expect.objectContaining({ outcome: "unknown" }),
          expect.objectContaining({ outcome: null }),
        ]);
        yield* Deferred.succeed(release, undefined);
        yield* waitFor(
          fireRows(org),
          (fires) =>
            fires.length === 4 &&
            fires.every(({ outcome }) => outcome === "sent")
        );
      })
    )
  );
  test.effect(
    "recovers queued work without copying content or the rule to another workspace",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const { armAt, now, org, send, slackUserId, source, teamId } =
            yield* fixture(true);
          yield* armAt(1);
          expect(yield* send(1, "Do not copy to another workspace")).toBe(202);
          expect(deliveredTo(slackUserId)).toHaveLength(0);
          yield* workers;
          yield* waitFor(
            fireRows(org),
            (fires) => fires[0]?.outcome === "sent"
          );
          expect(
            deliveredTo(slackUserId).map(({ params }) => params.get("text"))
          ).toEqual([
            `New in Slack\n<https://slack.com/app_redirect?team=${teamId}&channel=${source}&message_ts=${slackTs(now, 1)}|Open in Slack>`,
          ]);
        })
      )
  );
  test.effect("rechecks visibility before retrying owner DMs", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const { armAt, now, org, send, slackUserId, source, teamId } =
          yield* fixture();
        yield* armAt(1);
        const entered = yield* Deferred.make<void>();
        const release = yield* Deferred.make<void>();
        yield* withHandler("chat.postMessage", (call) =>
          call.params.get("channel") === slackUserId &&
          call.params.get("text")?.includes("Private excerpt")
            ? Deferred.succeed(entered, undefined).pipe(
                Effect.zipRight(Deferred.await(release)),
                Effect.as({ body: { ok: false, error: "service_unavailable" } })
              )
            : postAsBot(call)
        );
        yield* workers;
        expect(yield* send(1, "Private excerpt")).toBe(202);
        yield* Deferred.await(entered).pipe(Effect.timeout("5 seconds"));
        yield* execute(sql`
          insert into ledger.restricted_scopes (org_id, key_scope, viewers)
          select distinct org_id, key_scope, '{}'::text[] from ledger.events where org_id = ${org}
          on conflict (org_id, key_scope) do update set viewers = excluded.viewers`);
        yield* Deferred.succeed(release, undefined);
        yield* waitFor(fireRows(org), (fires) => fires[0]?.outcome === "sent");
        const copies = deliveredTo(slackUserId).map(({ params }) =>
          params.get("text")
        );
        expect(copies).toEqual([
          expect.stringContaining("> Private excerpt"),
          `New in Slack\n<https://slack.com/app_redirect?team=${teamId}&channel=${source}&message_ts=${slackTs(now, 1)}|Open in Slack>`,
        ]);
      })
    )
  );
});
