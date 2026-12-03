import type { ChatChange } from "@avazal/chat/domain/changes";
import type {
  ChatProviderError,
  ChatWriteError,
} from "@avazal/chat/domain/errors";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import { Clock, Effect, Option } from "effect";
import { dndAt, dndSeen } from "../../mapping/dnd";
import { DndStatus } from "../../schemas/events/inner-events";
import { PresenceInfo } from "../../schemas/responses";
import type { SlackMethod } from "../../transport/tiers";
import type { Params, SessionCall } from "../../transport/wire";

export interface PresenceDeps {
  readonly now: Effect.Effect<Date>;
  readonly read: SessionCall<ChatProviderError>;
  readonly write: (
    method: SlackMethod,
    params: Params,
    settled?: ReadonlySet<string>
  ) => Effect.Effect<void, ChatWriteError>;
}

const SCHEDULE_ALREADY_ENDED = new Set(["not_in_dnd"]);

export const makePresence = ({
  now,
  read,
  write,
}: PresenceDeps): Pick<
  ChatSession,
  "ownPresence" | "ownDnd" | "presence" | "setDnd" | "setPresence" | "setStatus"
> => ({
  ownPresence: () =>
    Effect.map(read("users.getPresence", {}, PresenceInfo), ({ result }) => ({
      active: result.presence === "active",
      connections: result.connection_count,
    })),
  ownDnd: (memberId) =>
    Effect.gen(function* () {
      const at = yield* now;
      const { result } = yield* read("dnd.info", {}, DndStatus);
      return [dndSeen(memberId, result, at)];
    }),
  presence: (memberIds) =>
    Effect.gen(function* () {
      const at = yield* now;
      const changes = yield* Effect.forEach(memberIds, (memberId) =>
        Effect.map(
          read("users.getPresence", { user: memberId }, PresenceInfo),
          ({ result }): ChatChange => ({
            _tag: "PresenceSeen",
            memberId,
            state: result.presence === "active" ? "active" : "away",
            at,
          })
        )
      );
      return { changes, next: Option.none<string>() };
    }),
  setDnd: (until) =>
    Effect.gen(function* () {
      if (until === null) {
        const status = read("dnd.info", {}, DndStatus);
        const { result } = yield* status;
        let current = dndAt(result, yield* now);
        if (current.snoozed !== null) {
          const afterSnooze = yield* write("dnd.endSnooze", {}).pipe(
            Effect.zipRight(status),
            Effect.catchTag("Rejected", (error) =>
              error.code === "snooze_end_failed"
                ? status.pipe(
                    Effect.flatMap((latest) =>
                      latest.result.snooze_enabled === false
                        ? Effect.succeed(latest)
                        : Effect.fail(error)
                    )
                  )
                : Effect.fail(error)
            )
          );
          current = dndAt(afterSnooze.result, yield* now);
        }
        if (current.scheduled !== null) {
          yield* write("dnd.endDnd", {}, SCHEDULE_ALREADY_ENDED);
        }
        return;
      }
      const minutes = Math.max(
        1,
        Math.ceil((until.getTime() - (yield* Clock.currentTimeMillis)) / 60_000)
      );
      return yield* write("dnd.setSnooze", { num_minutes: minutes });
    }),
  setPresence: (state) => write("users.setPresence", { presence: state }),
  setStatus: (status) =>
    write("users.profile.set", {
      profile: JSON.stringify({
        status_text: status.text,
        status_emoji: status.emoji ?? "",
        status_expiration:
          status.expiresAt === null
            ? 0
            : Math.floor(status.expiresAt.getTime() / 1000),
      }),
    }),
});
