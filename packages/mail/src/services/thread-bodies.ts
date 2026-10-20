import { SecretBox } from "@avazal/auth/secret-box";
import type { Session } from "@avazal/schema/mail";
import { Array as Arr, Context, Effect, Layer } from "effect";
import type { MailAccountId } from "../domain/account";
import { DeliveryReports } from "../ports/delivery-reports";
import { MailProvider } from "../ports/mail-provider";
import { MailStore } from "../repositories/mail-store";
import { hydrate } from "./hydrate-messages";

const OPEN_BUDGET = "8 seconds";

export interface ThreadBodiesShape {
  readonly ensure: (viewer: Session, threadId: string) => Effect.Effect<void>;
}

export class ThreadBodies extends Context.Tag("@avazal/mail/ThreadBodies")<
  ThreadBodies,
  ThreadBodiesShape
>() {}

export const ThreadBodiesLive = Layer.effect(
  ThreadBodies,
  Effect.gen(function* () {
    const store = yield* MailStore;
    const context = Context.make(MailStore, store).pipe(
      Context.add(SecretBox, yield* SecretBox),
      Context.add(MailProvider, yield* MailProvider),
      Context.add(DeliveryReports, yield* DeliveryReports)
    );

    const refresh = (
      accountId: MailAccountId,
      messageIds: Parameters<typeof hydrate>[1]
    ) =>
      Effect.gen(function* () {
        const account = yield* store.load(accountId);
        if (account !== undefined) {
          yield* hydrate(account, messageIds, "realtime");
        }
      });

    return ThreadBodies.of({
      ensure: (viewer, threadId) =>
        Effect.gen(function* () {
          const stale = yield* store.staleBodies(viewer, threadId);
          const byAccount = Arr.groupBy(stale, (body) => body.accountId);
          yield* Effect.forEach(
            Object.entries(byAccount),
            ([accountId, bodies]) =>
              refresh(
                accountId as MailAccountId,
                bodies.map((body) => body.messageId)
              ),
            { concurrency: "unbounded", discard: true }
          );
        }).pipe(
          Effect.timeoutFail({
            duration: OPEN_BUDGET,
            onTimeout: () => "timed out" as const,
          }),
          Effect.catchAll((error) =>
            Effect.logWarning("thread bodies not refreshed").pipe(
              Effect.annotateLogs({
                reason: typeof error === "string" ? error : error._tag,
              })
            )
          ),
          Effect.provide(context),
          Effect.withSpan("ThreadBodies.ensure"),
          Effect.annotateLogs({
            organizationId: viewer.organizationId,
            threadId,
          })
        ),
    });
  })
);
