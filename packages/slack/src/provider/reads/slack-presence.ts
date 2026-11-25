import type { ChatChange } from "@avazal/chat/domain/changes";
import type {
  ChatProviderError,
  ChatWriteError,
} from "@avazal/chat/domain/errors";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import { Clock, Effect, Option } from "effect";
import { PresenceInfo } from "../../schemas/responses";
import type { SlackMethod } from "../../transport/tiers";
import type { Params, SessionCall } from "../../transport/wire";

export interface PresenceDeps {
  readonly now: Effect.Effect<Date>;
  readonly read: SessionCall<ChatProviderError>;
  readonly write: (
    method: SlackMethod,
    params: Params
  ) => Effect.Effect<void, ChatWriteError>;
}

export const makePresence = ({
  now,
  read,
  write,
}: PresenceDeps): Pick<
  ChatSession,
  "ownConnections" | "presence" | "setDnd" | "setPresence" | "setStatus"
> => ({
  ownConnections: () =>
    Effect.map(
      read("users.getPresence", {}, PresenceInfo),
      ({ result }) => result.connection_count
    ),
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
        return yield* write("dnd.endSnooze", {});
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
