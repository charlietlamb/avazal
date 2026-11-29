import { HttpClient } from "@effect/platform";
import { Effect, type Redacted, Schema } from "effect";
import { bearer, vendorHttp } from "../vendor-http";
import { restApi } from "./hoplite-api";

export const ThreadReply = Schema.Struct({
  thread: Schema.Struct({ id: Schema.String }),
});

export interface HopliteThreadTarget {
  readonly apiUrl: string;
  readonly key: Redacted.Redacted<string>;
  readonly projectId: string;
}

export interface HopliteThreadInput {
  readonly metadata: Readonly<Record<string, string>>;
  readonly prompt: string;
  readonly requestId: string;
  readonly title: string;
}

export const hopliteThreadUrl = (threadId: string) =>
  `https://app.hoplite.sh/threads/${encodeURIComponent(threadId)}`;

export const hopliteThreadRoute = ({
  apiUrl,
  key,
  projectId,
}: HopliteThreadTarget) =>
  Effect.map(HttpClient.HttpClient, (http) => {
    const api = restApi(
      vendorHttp(http, {
        vendor: "Hoplite",
        baseUrl: apiUrl,
        token: Effect.succeed(key),
        authorize: bearer,
      })
    );
    return {
      start: ({ requestId, prompt, title, metadata }: HopliteThreadInput) =>
        api
          .json(
            {
              method: "POST",
              path: "/api/threads",
              idempotencyKey: requestId,
              body: { projectId, prompt, title, metadata, autoMerge: false },
            },
            ThreadReply
          )
          .pipe(
            Effect.map(({ thread }) => ({
              id: thread.id,
              url: hopliteThreadUrl(thread.id),
            })),
            Effect.withSpan("HopliteThread.start")
          ),
    };
  });
