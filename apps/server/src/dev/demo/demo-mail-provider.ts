import type { MailProviderShape } from "@avazal/mail/ports/mail-provider";
import { makeSandboxProvider } from "@avazal/mail/services/providers/sandbox-provider";
import { Effect } from "effect";
import { DemoInbox } from "./demo-inbox";

export const makeDemoSandboxProvider = Effect.gen(function* () {
  const sandbox = yield* makeSandboxProvider;
  const inbox = yield* DemoInbox;
  return {
    mailbox: (accountId) => ({
      ...sandbox.mailbox(accountId),
      pullChanges: (cursor) =>
        Effect.map(inbox.since(cursor), ({ cursor: next, upserted }) => ({
          cursor: next,
          upserted,
          deleted: [],
          relabeled: [],
          next: undefined,
        })),
      fetchMessages: (ids) =>
        Effect.map(inbox.find(ids), (messages) =>
          messages.map(({ body: _body, ...header }) => header)
        ),
      fetchBodies: inbox.find,
    }),
  } satisfies MailProviderShape;
});
