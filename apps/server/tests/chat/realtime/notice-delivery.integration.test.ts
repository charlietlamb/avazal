import { expect } from "bun:test";
import { ingestPayloads } from "@avazal/chat-sync/repositories/ingest-payload";
import { ChatSync } from "@avazal/chat-sync/services/chat-sync";
import { Database } from "@avazal/db/client";
import { chatDelivery, chatMembership, chatPresence } from "@avazal/db/schema";
import { type Envelope, SlackFake } from "@avazal/fakes/slack/slack-fake";
import {
  NOTICE_ACK_PATH,
  NOTICE_CLAIM_PATH,
  NOTICE_OFFERS_PATH,
  NOTICE_RELEASE_PATH,
} from "@avazal/schema/api/chat/notices";
import {
  decodeNoticeFrame,
  isRetraction,
} from "@avazal/schema/chat/notices/notice";
import { it } from "@avazal/testing/effect-test";
import { and, eq, isNotNull } from "drizzle-orm";
import { Clock, type Duration, Effect, Fiber, Option, Schedule } from "effect";
import { ChatApiHarness, signedIn } from "../chat-read-harness";
import { connectSlack, json, SLACK } from "../chat-write-harness";
import { openStream } from "./chat-stream";

type NoticeStream = Effect.Effect.Success<ReturnType<typeof openStream>>;
const LEGACY_PATH = "/v1/notices/events";

const open = (stream: NoticeStream) =>
  Effect.gen(function* () {
    expect(stream.status).toBe(200);
    expect(yield* stream.next).toBe(": connected\nretry: 3000");
    const [id, event] = (yield* stream.next).split("\n");
    expect(event).toBe("event: cursor");
    return id?.slice(4);
  });

const nextNoticeFrame = (stream: NoticeStream) =>
  Effect.gen(function* () {
    let frame = yield* stream.next;
    while (frame.includes("event: cursor")) {
      frame = yield* stream.next;
    }
    const [id, , data] = frame.split("\n");
    return {
      cursor: id?.slice(4),
      notice: Option.getOrThrow(decodeNoticeFrame(data?.slice(6))),
    };
  });

const offer = (
  stream: NoticeStream,
  wait: Duration.DurationInput = "5 seconds"
) =>
  nextNoticeFrame(stream).pipe(
    Effect.map(({ notice }) => {
      if (isRetraction(notice)) {
        throw new Error("Expected an offer, received a retraction");
      }
      return notice;
    }),
    Effect.timeout(wait)
  );

it.live(ChatApiHarness, 60_000)("notice delivery", (it) => {
  it.effect("retracts an acknowledged mention edited while disconnected", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const sync = yield* ChatSync;
      const payloads = yield* ingestPayloads;
      const { call, memberId, session, workspaceId } = yield* connectSlack(
        "notice-edit-offline"
      );
      const cookie = session.jar.header();
      const ingest = (deliveryId: string, envelope: Envelope) =>
        Effect.gen(function* () {
          const sealedPayload = yield* payloads.seal(
            { workspaceId, deliveryId },
            JSON.stringify(envelope)
          );
          yield* sync.handle({
            _tag: "ChatIngest",
            workspaceId,
            provider: "slack",
            deliveryId,
            sealedPayload,
          });
        });
      yield* fake.setAutoEvents(false);
      const { candidate, cursor, ts } = yield* Effect.scoped(
        Effect.gen(function* () {
          const stream = yield* openStream(NOTICE_OFFERS_PATH, cookie);
          yield* open(stream);
          const posted = yield* fake.post({
            channel: SLACK.general,
            user: SLACK.bob,
            text: `<@${memberId}> original`,
            blocks: [
              {
                type: "rich_text",
                elements: [
                  {
                    type: "rich_text_section",
                    elements: [
                      { type: "user", user_id: memberId },
                      { type: "text", text: " original" },
                    ],
                  },
                ],
              },
            ],
          });
          yield* ingest("Ev0MENTIONORIGINAL", posted.envelope);
          const frame = yield* nextNoticeFrame(stream).pipe(
            Effect.timeout("5 seconds")
          );
          expect(frame.notice).toMatchObject({ reason: "mention" });
          expect(frame.cursor).toBeDefined();
          const request = json("POST", {
            id: frame.notice.id,
            clientId: crypto.randomUUID(),
          });
          expect(yield* call(NOTICE_CLAIM_PATH, request)).toEqual({
            status: 200,
            body: true,
          });
          expect(yield* call(NOTICE_ACK_PATH, request)).toEqual({
            status: 200,
            body: true,
          });
          return {
            candidate: frame.notice,
            cursor: frame.cursor,
            ts: posted.ts,
          };
        })
      );
      yield* ingest(
        "Ev0MENTIONEDITED",
        yield* fake.edit({
          channel: SLACK.general,
          ts,
          text: "No mention remains",
        })
      );
      const frame = yield* Effect.scoped(
        Effect.gen(function* () {
          const resumed = yield* openStream(NOTICE_OFFERS_PATH, cookie, cursor);
          expect(yield* resumed.next).toBe(": connected\nretry: 3000");
          return yield* nextNoticeFrame(resumed).pipe(
            Effect.timeout("5 seconds")
          );
        })
      );
      expect(frame.notice).toEqual({
        _tag: "NoticeRetracted",
        id: candidate.id,
      });
    }).pipe(Effect.scoped)
  );

  it.effect(
    "recovers released and expired claims across reconnects without replaying acknowledged or retracted notices",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const fake = yield* SlackFake;
        const sync = yield* ChatSync;
        const payloads = yield* ingestPayloads;
        const { call, session, workspaceId, dm, memberId, organizationId } =
          yield* connectSlack("notice-eligible-client");
        const cookie = session.jar.header();
        const first = yield* openStream(NOTICE_OFFERS_PATH, cookie);
        const second = yield* openStream(NOTICE_OFFERS_PATH, cookie);
        const cursor = yield* open(first);
        yield* open(second);

        const text = "This offer must not be owned by the first feed";
        yield* fake.setAutoEvents(false);
        const posted = yield* fake.post({ channel: dm, text, user: SLACK.bob });
        const ingest = (deliveryId: string, envelope: Envelope) =>
          Effect.gen(function* () {
            const sealedPayload = yield* payloads.seal(
              { workspaceId, deliveryId },
              JSON.stringify(envelope)
            );
            yield* sync.handle({
              _tag: "ChatIngest",
              workspaceId,
              provider: "slack",
              deliveryId,
              sealedPayload,
            });
          });
        yield* ingest("Ev0NOTICEELIGIBLE", posted.envelope);

        const candidate = yield* offer(first);
        expect(candidate).toMatchObject({ body: text, reason: "dm" });
        expect(yield* offer(second)).toEqual(candidate);
        const resumed = yield* openStream(NOTICE_OFFERS_PATH, cookie, cursor);
        expect(yield* resumed.next).toBe(": connected\nretry: 3000");
        expect(yield* offer(resumed)).toEqual(candidate);

        const owner = crypto.randomUUID();
        const other = crypto.randomUUID();
        const unrelated = yield* signedIn("notice-unrelated-client");
        const postClaim = (id: string, clientId: string) =>
          json("POST", { id, clientId });
        expect(
          yield* unrelated.call(
            NOTICE_CLAIM_PATH,
            postClaim(candidate.id, other)
          )
        ).toEqual({ status: 200, body: false });
        expect(
          yield* call(NOTICE_CLAIM_PATH, postClaim("not-offered", owner))
        ).toEqual({
          status: 200,
          body: false,
        });
        const claim = (clientId: string) =>
          call(NOTICE_CLAIM_PATH, postClaim(candidate.id, clientId));
        const now = yield* Clock.currentTimeMillis;
        const setSchedule = (
          start: Date | null,
          end: Date | null,
          snooze: Date | null = null
        ) => {
          const schedule = {
            dndScheduleStart: start,
            dndScheduleEnd: end,
            dndUntil: snooze,
          };
          return Effect.promise(() =>
            db
              .insert(chatPresence)
              .values({
                workspaceId,
                memberExternalId: memberId,
                organizationId,
                ...schedule,
              })
              .onConflictDoUpdate({
                target: [
                  chatPresence.workspaceId,
                  chatPresence.memberExternalId,
                ],
                set: schedule,
              })
          );
        };
        yield* setSchedule(new Date(now - 1000), new Date(now + 60_000));
        expect(yield* claim(owner)).toEqual({ status: 200, body: false });
        const paused = yield* openStream(NOTICE_OFFERS_PATH, cookie);
        yield* open(paused);
        expect(
          yield* Effect.option(offer(paused).pipe(Effect.timeout("250 millis")))
        ).toEqual(Option.none());
        yield* setSchedule(null, null, new Date(now + 60_000));
        expect(yield* claim(owner)).toEqual({ status: 200, body: false });
        yield* setSchedule(new Date(now + 30_000), new Date(now + 60_000));

        if (candidate.place === null) {
          throw new Error("Expected a message notice");
        }
        const { conversationId } = candidate.place;
        const markRead = (at: Date | null, id: string | null) =>
          Effect.promise(() =>
            db
              .update(chatMembership)
              .set({ lastReadAt: at, lastReadMessageId: id })
              .where(eq(chatMembership.conversationId, conversationId))
          );
        yield* markRead(candidate.at, posted.ts);
        expect(yield* claim(owner)).toEqual({ status: 200, body: false });
        const alreadyRead = yield* openStream(NOTICE_OFFERS_PATH, cookie);
        yield* open(alreadyRead);
        expect(
          yield* Effect.option(
            offer(alreadyRead).pipe(Effect.timeout("250 millis"))
          )
        ).toEqual(Option.none());
        yield* markRead(null, null);

        const [a, b] = yield* Effect.all([claim(owner), claim(other)], {
          concurrency: "unbounded",
        });
        expect([a.status, b.status]).toEqual([200, 200]);
        expect([a.body, b.body].sort()).toEqual([false, true]);
        expect(yield* claim(a.body ? owner : other)).toEqual({
          status: 200,
          body: true,
        });

        const winner = a.body ? owner : other;
        const peer = a.body ? other : owner;
        const release = (clientId: string) =>
          call(NOTICE_RELEASE_PATH, postClaim(candidate.id, clientId));
        expect(yield* release(peer)).toEqual({ status: 200, body: false });
        expect(
          yield* unrelated.call(
            NOTICE_RELEASE_PATH,
            postClaim(candidate.id, winner)
          )
        ).toEqual({ status: 200, body: false });
        expect(yield* claim(peer)).toEqual({ status: 200, body: false });

        expect(yield* release(winner)).toEqual({ status: 200, body: true });
        for (const stream of [first, second, resumed]) {
          expect(yield* offer(stream)).toEqual(candidate);
        }
        expect(yield* claim(peer)).toEqual({ status: 200, body: true });
        expect(yield* release(winner)).toEqual({ status: 200, body: false });
        expect(yield* claim(winner)).toEqual({ status: 200, body: false });

        yield* Effect.promise(() =>
          db
            .update(chatDelivery)
            .set({ noticeLeaseUntil: new Date(0) })
            .where(
              and(
                eq(chatDelivery.provider, "notice"),
                eq(chatDelivery.noticeFeedId, peer)
              )
            )
        );
        const fresh = yield* openStream(NOTICE_OFFERS_PATH, cookie);
        const freshCursor = yield* open(fresh);
        expect(yield* offer(fresh)).toEqual(candidate);
        expect(yield* claim(winner)).toEqual({ status: 200, body: true });
        const ack = (clientId: string) =>
          call(NOTICE_ACK_PATH, postClaim(candidate.id, clientId));
        expect(yield* ack(peer)).toEqual({ status: 200, body: false });
        expect(
          yield* unrelated.call(
            NOTICE_ACK_PATH,
            postClaim(candidate.id, winner)
          )
        ).toEqual({ status: 200, body: false });
        expect(yield* ack(winner)).toEqual({ status: 200, body: true });
        expect(yield* ack(winner)).toEqual({ status: 200, body: true });
        expect(yield* claim(peer)).toEqual({ status: 200, body: false });
        expect(yield* claim(winner)).toEqual({ status: 200, body: false });
        expect(yield* release(winner)).toEqual({ status: 200, body: false });

        yield* ingest("Ev0NOTICERETRACTED", yield* fake.remove(dm, posted.ts));
        const retraction = {
          _tag: "NoticeRetracted",
          id: candidate.id,
        } as const;
        const afterDelete = yield* openStream(
          NOTICE_OFFERS_PATH,
          cookie,
          freshCursor
        );
        expect(yield* afterDelete.next).toBe(": connected\nretry: 3000");
        for (const stream of [fresh, afterDelete]) {
          const next = stream.next.pipe(Effect.timeout("5 seconds"));
          let frame = yield* next;
          while (frame.includes("event: cursor")) {
            frame = yield* next;
          }
          expect(
            Option.getOrThrow(decodeNoticeFrame(frame.split("\n")[2]?.slice(6)))
          ).toEqual(retraction);
        }
        const beforePreferences = yield* openStream(NOTICE_OFFERS_PATH, cookie);
        yield* open(beforePreferences);
        const nextPost = yield* fake.post({
          channel: dm,
          text: "A queued preview",
          user: SLACK.bob,
        });
        yield* ingest("Ev0NOTICEPREFERENCE", nextPost.envelope);
        const queued = yield* offer(beforePreferences);
        expect(queued.body).toBe("A queued preview");

        const prefs = (patch: object) =>
          call("/v1/chat/preferences", json("PUT", patch));
        expect(
          (yield* prefs({ showPreview: true, density: "compact" })).status
        ).toBe(200);
        const unchangedReplay = yield* openStream(NOTICE_OFFERS_PATH, cookie);
        yield* open(unchangedReplay);
        expect(yield* offer(unchangedReplay)).toEqual(queued);
        expect(
          yield* call(NOTICE_CLAIM_PATH, postClaim(queued.id, owner))
        ).toEqual({
          status: 200,
          body: true,
        });

        expect((yield* prefs({ showPreview: false })).status).toBe(200);
        expect(
          yield* call(NOTICE_CLAIM_PATH, postClaim(queued.id, owner))
        ).toEqual({
          status: 200,
          body: false,
        });
        expect(
          yield* call(NOTICE_CLAIM_PATH, postClaim(queued.id, other))
        ).toEqual({
          status: 200,
          body: false,
        });
        yield* Effect.scoped(
          Effect.gen(function* () {
            const changedReplay = yield* openStream(NOTICE_OFFERS_PATH, cookie);
            yield* open(changedReplay);
            expect(
              yield* Effect.option(offer(changedReplay, "250 millis"))
            ).toEqual(Option.none());
          })
        );
        const redactedFeed = yield* openStream(NOTICE_OFFERS_PATH, cookie);
        yield* open(redactedFeed);

        const withoutPreview = yield* fake.post({
          channel: dm,
          text: "A private preview",
          user: SLACK.bob,
        });
        yield* ingest("Ev0NOTICEWITHOUTPREVIEW", withoutPreview.envelope);
        const updated = yield* offer(redactedFeed);
        expect(updated.id).not.toBe(queued.id);
        expect(updated.body).not.toContain("A private preview");
        expect(
          yield* call(NOTICE_CLAIM_PATH, postClaim(updated.id, owner))
        ).toEqual({
          status: 200,
          body: true,
        });
        expect(
          yield* call(NOTICE_ACK_PATH, postClaim(updated.id, owner))
        ).toEqual({
          status: 200,
          body: true,
        });

        const threadFeed = yield* openStream(NOTICE_OFFERS_PATH, cookie);
        yield* open(threadFeed);
        const reply = yield* fake.post({
          channel: dm,
          text: "Queued thread reply",
          threadTs: withoutPreview.ts,
          user: SLACK.bob,
        });
        yield* ingest("Ev0NOTICETHREADREPLY", reply.envelope);
        const replyOffer = yield* offer(threadFeed);
        expect(replyOffer.place).toMatchObject({
          threadRootId: withoutPreview.ts,
        });
        yield* markRead(replyOffer.at, reply.ts);
        expect(
          yield* call(NOTICE_CLAIM_PATH, postClaim(replyOffer.id, owner))
        ).toEqual({ status: 200, body: true });

        expect(
          (yield* call(
            "/v1/realtime/read",
            json("POST", {
              conversationId,
              threadRootId: withoutPreview.ts,
              messageId: reply.ts,
            })
          )).status
        ).toBe(204);
        expect(
          yield* call(NOTICE_CLAIM_PATH, postClaim(replyOffer.id, owner))
        ).toEqual({ status: 200, body: false });
        expect(
          yield* call(NOTICE_RELEASE_PATH, postClaim(replyOffer.id, owner))
        ).toEqual({ status: 200, body: true });
        const threadRead = yield* openStream(NOTICE_OFFERS_PATH, cookie);
        yield* open(threadRead);
        expect(
          yield* Effect.option(
            offer(threadRead).pipe(Effect.timeout("250 millis"))
          )
        ).toEqual(Option.none());
      }).pipe(Effect.scoped)
  );
  it.effect(
    "coordinates legacy and claim-capable notice feeds on the same API",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const fake = yield* SlackFake;
        const sync = yield* ChatSync;
        const payloads = yield* ingestPayloads;
        const { call, session, workspaceId, dm, organizationId } =
          yield* connectSlack("notice-mixed-client");
        const cookie = session.jar.header();
        yield* fake.setAutoEvents(false);
        const post = (deliveryId: string) =>
          Effect.gen(function* () {
            const posted = yield* fake.post({
              channel: dm,
              text: deliveryId,
              user: SLACK.bob,
            });
            const sealedPayload = yield* payloads.seal(
              { workspaceId, deliveryId },
              JSON.stringify(posted.envelope)
            );
            yield* sync.handle({
              _tag: "ChatIngest",
              workspaceId,
              provider: "slack",
              deliveryId,
              sealedPayload,
            });
          });
        const clientId = crypto.randomUUID();
        const claim = (id: string) =>
          call(NOTICE_CLAIM_PATH, json("POST", { id, clientId }));

        const legacyOnly = yield* Effect.scoped(
          Effect.gen(function* () {
            const firstLegacy = yield* openStream(LEGACY_PATH, cookie);
            yield* open(firstLegacy);
            yield* post("Ev0NOTICELEGACYONLY");
            const notice = yield* offer(firstLegacy);
            expect(notice.body).toBe("Ev0NOTICELEGACYONLY");
            return notice;
          })
        );
        expect(legacyOnly).not.toHaveProperty("offered");
        expect(yield* claim(legacyOnly.id)).toEqual({
          status: 200,
          body: false,
        });

        yield* Effect.scoped(
          Effect.gen(function* () {
            const earlyLegacy = yield* openStream(LEGACY_PATH, cookie);
            yield* open(earlyLegacy);
            const legacyRead = yield* Effect.fork(
              Effect.option(offer(earlyLegacy, "1500 millis"))
            );
            yield* post("Ev0NOTICELEGACYFIRST");
            yield* Effect.promise(() =>
              db
                .select({ id: chatDelivery.deliveryId })
                .from(chatDelivery)
                .where(
                  and(
                    eq(chatDelivery.provider, "notice"),
                    eq(chatDelivery.noticeOrganizationId, organizationId),
                    isNotNull(chatDelivery.noticePayload)
                  )
                )
                .limit(1)
            ).pipe(
              Effect.repeat({
                schedule: Schedule.spaced("10 millis"),
                until: (rows) => rows.length > 0,
              }),
              Effect.timeout("2 seconds")
            );
            const capable = yield* openStream(NOTICE_OFFERS_PATH, cookie);
            yield* open(capable);
            const preferred = yield* offer(capable);
            expect(preferred).toMatchObject({
              body: "Ev0NOTICELEGACYFIRST",
              offered: true,
            });
            expect(yield* claim(preferred.id)).toEqual({
              status: 200,
              body: true,
            });
            expect(
              yield* call(
                NOTICE_ACK_PATH,
                json("POST", { id: preferred.id, clientId })
              )
            ).toEqual({ status: 200, body: true });
            expect(yield* Fiber.join(legacyRead)).toEqual(Option.none());
          })
        );

        const modern = yield* openStream(NOTICE_OFFERS_PATH, cookie);
        const cursor = yield* open(modern);
        expect(cursor).toBeDefined();
        yield* post("Ev0NOTICECLIENTFIRST");
        const candidate = yield* offer(modern);
        expect(candidate).toMatchObject({
          body: "Ev0NOTICECLIENTFIRST",
          offered: true,
        });
        expect(yield* claim(candidate.id)).toEqual({ status: 200, body: true });
        const afterSkip = yield* Effect.scoped(
          Effect.gen(function* () {
            const stream = yield* openStream(LEGACY_PATH, cookie, cursor);
            return yield* open(stream);
          })
        );
        expect(afterSkip).toBeDefined();
        expect(afterSkip).not.toBe(cursor);

        if (candidate.place === null) {
          throw new Error("Expected a message notice");
        }
        const { conversationId } = candidate.place;
        const markRead = (at: Date | null) =>
          Effect.promise(() =>
            db
              .update(chatMembership)
              .set({ lastReadAt: at, lastReadMessageId: null })
              .where(eq(chatMembership.conversationId, conversationId))
          );
        yield* Effect.promise(() =>
          db
            .update(chatDelivery)
            .set({ noticeLeaseUntil: new Date(0) })
            .where(eq(chatDelivery.noticeFeedId, clientId))
        );
        yield* markRead(new Date(candidate.at.getTime() + 1000));
        yield* Effect.scoped(
          Effect.gen(function* () {
            const readLegacy = yield* openStream(
              LEGACY_PATH,
              cookie,
              afterSkip
            );
            yield* open(readLegacy);
            expect(
              yield* Effect.option(
                offer(readLegacy).pipe(Effect.timeout("250 millis"))
              )
            ).toEqual(Option.none());
          })
        );
        yield* markRead(null);

        const legacyDelivery = yield* Effect.scoped(
          Effect.gen(function* () {
            const resumedLegacy = yield* openStream(
              LEGACY_PATH,
              cookie,
              afterSkip
            );
            yield* open(resumedLegacy);
            return yield* offer(resumedLegacy);
          })
        );
        expect(legacyDelivery.id).toBe(candidate.id);
        expect(legacyDelivery).not.toHaveProperty("offered");
        expect(yield* claim(candidate.id)).toEqual({
          status: 200,
          body: false,
        });
        expect(
          yield* call(
            NOTICE_ACK_PATH,
            json("POST", { id: candidate.id, clientId })
          )
        ).toEqual({ status: 200, body: false });

        const releaseFeed = yield* openStream(NOTICE_OFFERS_PATH, cookie);
        yield* open(releaseFeed);
        yield* post("Ev0NOTICELEGACYRELEASE");
        const releasable = yield* offer(releaseFeed);
        expect(releasable.body).toBe("Ev0NOTICELEGACYRELEASE");
        expect(yield* claim(releasable.id)).toEqual({
          status: 200,
          body: true,
        });
        const recovered = yield* Effect.scoped(
          Effect.gen(function* () {
            const nowLegacy = yield* openStream(LEGACY_PATH, cookie);
            yield* open(nowLegacy);
            expect(
              yield* call(
                NOTICE_RELEASE_PATH,
                json("POST", { id: releasable.id, clientId })
              )
            ).toEqual({ status: 200, body: true });
            return yield* offer(nowLegacy, "2 seconds");
          })
        );
        expect(recovered).toMatchObject({ id: releasable.id });
        expect(recovered).not.toHaveProperty("offered");
        expect(yield* claim(releasable.id)).toEqual({
          status: 200,
          body: false,
        });

        const expiryFeed = yield* openStream(NOTICE_OFFERS_PATH, cookie);
        yield* open(expiryFeed);
        yield* post("Ev0NOTICELEGACYPERIODIC");
        const expiring = yield* offer(expiryFeed);
        expect(expiring.body).toBe("Ev0NOTICELEGACYPERIODIC");
        expect(yield* claim(expiring.id)).toEqual({ status: 200, body: true });
        const legacy = yield* openStream(LEGACY_PATH, cookie);
        yield* open(legacy);
        yield* Effect.promise(() =>
          db
            .update(chatDelivery)
            .set({ noticeLeaseUntil: new Date(0) })
            .where(eq(chatDelivery.noticeFeedId, clientId))
        );
        const afterExpiry = yield* offer(legacy, "8 seconds");
        expect(afterExpiry.id).toBe(expiring.id);
        expect(afterExpiry).not.toHaveProperty("offered");
        expect(yield* claim(expiring.id)).toEqual({ status: 200, body: false });
      }).pipe(Effect.scoped)
  );
});
