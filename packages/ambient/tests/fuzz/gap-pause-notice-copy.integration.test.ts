import { expect } from "bun:test";
import { SentNotices } from "@avazal/chat/ports/sent-notices";
import { PAUSE_LABEL } from "@avazal/schema/ambient/triggers/pause-notice";
import { ANY } from "@avazal/schema/ambient/triggers/selection";
import { PauseReason, whenOf } from "@avazal/schema/ambient/triggers/trigger";
import type { Member } from "@avazal/schema/principal";
import { Effect } from "effect";
import { TriggerStore } from "../../src/repositories/trigger-store";
import { AmbientNotices } from "../../src/services/notices/notices";
import { EffectsTestLive, step, team } from "../support/effects-harness";
import { liveScope } from "./integrity-live-scope";

const pausedTrigger = (owner: Member) =>
  Effect.flatMap(TriggerStore, (store) =>
    store.insert(
      owner,
      {
        name: "Support bugs",
        scope: "team",
        when: whenOf({
          _tag: "Message",
          events: ANY,
          conditions: [
            { fieldId: "type", op: { _tag: "Is", values: ["bug"] } },
          ],
        }),
        agent: { _tag: "Avazal" },
        prompt: "Find the cause.",
      },
      true
    )
  );

liveScope(EffectsTestLive, 60_000)(
  "the pause notice and the table say the same thing",
  (it) => {
    it.effect(
      "TP-11 a trigger paused for no credits reads No credits in its notice, and every reason's notice body is the table's label",
      () =>
        Effect.gen(function* () {
          const { owner } = yield* team("gap-tp11", "slack");
          const trigger = yield* pausedTrigger(owner);
          const notices = yield* AmbientNotices;
          const reasons = PauseReason.literals;
          yield* Effect.forEach(reasons, (pauseReason) =>
            notices.send(
              owner,
              step(`trigger:${trigger.id}:paused:${pauseReason}`),
              Effect.succeed({
                effect: {
                  _tag: "Notify" as const,
                  subject: { _tag: "ChatMember" as const, member: "U0OWNER" },
                  who: owner.memberId,
                  template: "trigger_paused" as const,
                  triggerId: trigger.id,
                  pauseReason,
                },
                recipientId: owner.userId,
                target: { _tag: "ChatMember" as const, member: "U0OWNER" },
              })
            )
          );

          const shown = yield* Effect.flatMap(SentNotices, (sent) =>
            sent.between(
              { organizationId: owner.organizationId, userId: owner.userId },
              new Date(0),
              new Date(Date.now() + 60_000)
            )
          );

          expect(PAUSE_LABEL.no_credits).toBe("No credits");
          expect(shown.map(({ body }) => body).sort()).toEqual(
            reasons.map((reason) => PAUSE_LABEL[reason]).sort()
          );
          expect(shown.map(({ body }) => body)).toContain("No credits");
          expect(new Set(shown.map(({ title }) => title))).toEqual(
            new Set(["Support bugs paused"])
          );
        })
    );
  }
);
