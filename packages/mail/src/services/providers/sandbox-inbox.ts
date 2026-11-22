import type { MailAccountId } from "@avazal/schema/mail/events";
import { Clock, Context, Effect, Layer, Ref } from "effect";
import type { ProviderMessageWithBody } from "../../ports/mail-provider";

interface Delivered {
  readonly historyId: bigint;
  readonly message: ProviderMessageWithBody;
}

interface InboxState {
  readonly delivered: ReadonlyMap<MailAccountId, readonly Delivered[]>;
  readonly historyId: bigint;
}

export interface SandboxInboxShape {
  readonly deliver: (
    accountId: MailAccountId,
    message: ProviderMessageWithBody
  ) => Effect.Effect<bigint>;
  readonly latest: Effect.Effect<bigint>;
  readonly messages: (
    accountId: MailAccountId,
    providerMessageIds: readonly string[]
  ) => Effect.Effect<readonly ProviderMessageWithBody[]>;
  readonly since: (
    accountId: MailAccountId,
    historyId: bigint
  ) => Effect.Effect<readonly string[]>;
}

export class SandboxInbox extends Context.Tag("@avazal/mail/SandboxInbox")<
  SandboxInbox,
  SandboxInboxShape
>() {}

const deliveredTo = (state: InboxState, accountId: MailAccountId) =>
  state.delivered.get(accountId) ?? [];

export const SandboxInboxLive = Layer.effect(
  SandboxInbox,
  Effect.gen(function* () {
    const inbox = yield* Ref.make<InboxState>({
      delivered: new Map(),
      historyId: 0n,
    });

    return SandboxInbox.of({
      deliver: (accountId, message) =>
        Effect.flatMap(Clock.currentTimeMillis, (now) =>
          Ref.modify(inbox, (state) => {
            const historyId =
              state.historyId < BigInt(now)
                ? BigInt(now)
                : state.historyId + 1n;
            return [
              historyId,
              {
                historyId,
                delivered: new Map(state.delivered).set(accountId, [
                  ...deliveredTo(state, accountId),
                  { historyId, message },
                ]),
              },
            ];
          })
        ),
      latest: Effect.map(Ref.get(inbox), (state) => state.historyId),
      messages: (accountId, providerMessageIds) =>
        Effect.map(Ref.get(inbox), (state) => {
          const wanted = new Set(providerMessageIds);
          return deliveredTo(state, accountId)
            .map(({ message }) => message)
            .filter((message) => wanted.has(message.providerMessageId));
        }),
      since: (accountId, historyId) =>
        Effect.map(Ref.get(inbox), (state) =>
          deliveredTo(state, accountId)
            .filter((entry) => entry.historyId > historyId)
            .map(({ message }) => message.providerMessageId)
        ),
    });
  })
);
