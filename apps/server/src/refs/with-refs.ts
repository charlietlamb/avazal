import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { CurrentMember } from "@avazal/schema/principal";
import { richTextRefUrls } from "@avazal/schema/refs/link-urls";
import { ObjectRefs } from "@avazal/schema/refs/object-refs";
import type { ResolvedRefs } from "@avazal/schema/refs/refs-api";
import { Effect } from "effect";

export const messageUrls = (messages: readonly ChatMessage[]) =>
  messages.flatMap((message) => richTextRefUrls(message.content));

export const withRefs =
  <A extends { readonly refs?: ResolvedRefs }>(
    urlsOf: (value: A) => readonly string[]
  ) =>
  <E, R>(self: Effect.Effect<A, E, R>) =>
    Effect.flatMap(self, (value) => {
      const urls = urlsOf(value);
      return urls.length === 0
        ? Effect.succeed(value)
        : Effect.gen(function* () {
            const found = yield* (yield* ObjectRefs).resolve(
              yield* CurrentMember,
              urls
            );
            return found.size === 0
              ? value
              : { ...value, refs: Object.fromEntries(found) };
          });
    });

export const eachWithRefs =
  <A extends { readonly refs?: ResolvedRefs }>(
    urlsOf: (value: A) => readonly string[],
    concurrency: number
  ) =>
  <E, R>(self: Effect.Effect<readonly A[], E, R>) =>
    Effect.flatMap(self, (values) =>
      Effect.forEach(
        values,
        (value) => withRefs(urlsOf)(Effect.succeed(value)),
        { concurrency }
      )
    );
