import { expect } from "bun:test";
import { CHAT_EVENT_PAGE } from "@avazal/schema/chat/api/events";
import type { StoredChatEvent } from "@avazal/schema/chat/chat";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatChangedFrame } from "@avazal/schema/chat/live-events";
import {
  Member,
  MemberId,
  OrganizationId,
  UserId,
} from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option } from "effect";
import fc from "fast-check";
import { sharedChangedFrames } from "../../../src/routes/chat/events";

const SEED = 20_261_129;
const RUNS = 200;

const workspaceId = ChatWorkspaceId.make("chws_cursor");
const member = Member.make({
  userId: UserId.make("user_cursor"),
  organizationId: OrganizationId.make("org_cursor"),
  memberId: MemberId.make("member_cursor"),
  role: "member",
});

const stored = (seq: number): StoredChatEvent => ({
  seq,
  conversationId: null,
  event: { _tag: "presence.changed", memberId: ExternalId.make(`U${seq}`) },
  createdAt: new Date(0),
});

const workspaceLog = (hiddenEvery: number) => {
  let head = 0;
  const visibleAfter = (after: number) =>
    Array.from(
      { length: Math.max(0, head - after) },
      (_, index) => after + index + 1
    ).filter((seq) => hiddenEvery === 0 || seq % hiddenEvery !== 0);
  return {
    head: () => head,
    append: (count: number) => {
      head += count;
    },
    visibleAfter,
    events: {
      heads: () => Effect.sync(() => new Map([[workspaceId, head]])),
      list: (_session: unknown, _workspace: unknown, after: number) =>
        Effect.sync(() => {
          const rows = visibleAfter(after).slice(0, CHAT_EVENT_PAGE);
          const last = rows.at(-1) ?? 0;
          return Option.some({
            events: rows.map(stored),
            through:
              rows.length < CHAT_EVENT_PAGE ? Math.max(last, head) : last,
          });
        }),
    },
  };
};

const step = fc.oneof(
  fc.record({ append: fc.integer({ min: 1, max: 1200 }) }),
  fc.constant({ deliver: true })
);

const session = fc.record({
  history: fc.integer({ min: 0, max: 1500 }),
  hiddenEvery: fc.constantFrom(0, 3, 7),
  steps: fc.array(step, { minLength: 1, maxLength: 12 }),
});

it.effect(
  "every visible event after connect reaches the stream exactly once, in order, however bursts and coalesced signals fall",
  () =>
    Effect.sync(() =>
      fc.assert(
        fc.property(session, ({ history, hiddenEvery, steps }) => {
          const log = workspaceLog(hiddenEvery);
          log.append(history);
          const connectedAt = log.head();
          const changed = Effect.runSync(
            Effect.flatMap(
              sharedChangedFrames(
                log.events,
                { arrived: () => Effect.succeed(Option.none()) },
                () => Effect.succeed(() => Effect.succeed(true))
              ),
              (forSession) => forSession(member)
            )
          );
          const frames: ChatChangedFrame[] = [];
          for (const next of [...steps, { deliver: true }]) {
            if ("append" in next) {
              log.append(next.append);
            } else {
              frames.push(
                ...Effect.runSync(
                  changed({ _tag: "Changed", workspaceId, seq: log.head() })
                )
              );
            }
          }
          const delivered = frames.flatMap(({ events }) =>
            events.map(({ seq }) => seq)
          );
          expect(delivered).toEqual(log.visibleAfter(connectedAt));
          const seqs = frames.map(({ seq }) => seq);
          expect(seqs).toEqual(seqs.toSorted((a, b) => a - b));
          for (const frame of frames) {
            expect(frame.events.every(({ seq }) => seq <= frame.seq)).toBe(
              true
            );
          }
        }),
        { seed: SEED, numRuns: RUNS }
      )
    )
);
