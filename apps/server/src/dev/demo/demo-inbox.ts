import type { SyncCursor } from "@avazal/mail/domain/cursor";
import type { ProviderMessageWithBody } from "@avazal/mail/ports/mail-provider";
import { Context, Effect, Layer, Option, Ref } from "effect";

interface Delivered {
  readonly draft: string | undefined;
  readonly historyId: bigint;
  readonly message: ProviderMessageWithBody;
}

const MATCHED_LETTERS = 80;

const letters = (text: string) => text.replaceAll(/[^a-z0-9]/gi, "");

export interface DemoInboxShape {
  readonly deliver: (
    message: ProviderMessageWithBody,
    draft: string | undefined
  ) => Effect.Effect<bigint>;
  readonly draftFor: (prompt: string) => Effect.Effect<Option.Option<string>>;
  readonly find: (
    providerMessageIds: readonly string[]
  ) => Effect.Effect<readonly ProviderMessageWithBody[]>;
  readonly since: (cursor: SyncCursor) => Effect.Effect<{
    readonly cursor: SyncCursor;
    readonly upserted: readonly string[];
  }>;
}

export class DemoInbox extends Context.Tag("@avazal/server/DemoInbox")<
  DemoInbox,
  DemoInboxShape
>() {}

export const DemoInboxLive = Layer.effect(
  DemoInbox,
  Effect.map(Ref.make<readonly Delivered[]>([]), (state) =>
    DemoInbox.of({
      deliver: (message, draft) =>
        Ref.modify(state, (delivered) => {
          const historyId = BigInt(delivered.length + 1);
          return [historyId, [...delivered, { draft, historyId, message }]];
        }),
      draftFor: (prompt) =>
        Effect.map(Ref.get(state), (delivered) =>
          Option.fromNullable(
            delivered.findLast(
              ({ draft, message }) =>
                draft !== undefined &&
                letters(prompt).includes(
                  letters(message.body.text).slice(0, MATCHED_LETTERS)
                )
            )?.draft
          )
        ),
      find: (ids) =>
        Effect.map(Ref.get(state), (delivered) =>
          delivered
            .filter(({ message }) => ids.includes(message.providerMessageId))
            .map(({ message }) => message)
        ),
      since: (cursor) =>
        Effect.map(Ref.get(state), (delivered) => {
          const fresh = delivered.filter(
            ({ historyId }) => historyId > cursor.historyId
          );
          return {
            cursor: {
              _tag: "Sandbox",
              historyId: fresh.at(-1)?.historyId ?? cursor.historyId,
            },
            upserted: fresh.map(({ message }) => message.providerMessageId),
          };
        }),
    })
  )
);
