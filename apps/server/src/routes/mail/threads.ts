import { MailStore } from "@avazal/mail/mail-store";
import { CurrentSession } from "@avazal/schema/mail";
import { Effect } from "effect";

const MAX_THREADS = 500;

interface ThreadsRequest {
  readonly urlParams: { readonly limit: number };
}

export const listThreads = ({ urlParams }: ThreadsRequest) =>
  Effect.gen(function* () {
    const session = yield* CurrentSession;
    return yield* (yield* MailStore).inbox(
      session.organizationId,
      Math.min(Math.max(urlParams.limit, 1), MAX_THREADS)
    );
  }).pipe(Effect.withSpan("Inbox.threads"));
