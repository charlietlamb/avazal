import { InboxPage } from "@avazal/schema/agents/inbox";
import { rpcPath } from "@avazal/schema/public/rpc";
import { Console, Effect, Schema } from "effect";
import { callOperation } from "./client";

const WAIT_SECONDS = 50;
const decodePage = Schema.decodeUnknown(InboxPage);
const encodePrompt = Schema.encodeSync(InboxPage.fields.prompts.value);

const nextPage = (cursor: string | undefined) =>
  callOperation(rpcPath("inbox", "next"), {
    waitSeconds: WAIT_SECONDS,
    ...(cursor === undefined ? {} : { cursor }),
  }).pipe(Effect.flatMap(decodePage));

/* One JSON line per prompt, so an agent harness can read stdout line by line. */
export const listen = (cursor?: string) =>
  Effect.iterate(cursor, {
    while: () => true,
    body: (at) =>
      nextPage(at).pipe(
        Effect.tap((page) =>
          Effect.forEach(page.prompts, (prompt) =>
            Console.log(JSON.stringify(encodePrompt(prompt)))
          )
        ),
        Effect.map((page): string | undefined => page.cursor)
      ),
  });
