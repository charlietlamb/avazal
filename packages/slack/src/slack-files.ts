import type { ChatSession } from "@avazal/chat/chat-provider";
import { type ChatWriteError, Rejected } from "@avazal/chat/errors";
import { Transient } from "@avazal/google-sync/errors";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { type HttpClient, HttpClientRequest } from "@effect/platform";
import type { ResponseError } from "@effect/platform/HttpClientError";
import { Effect, Option, Redacted, type Schema, Stream } from "effect";
import { FileInfo } from "./schemas/responses";
import type { SlackMethod } from "./tiers";
import type { Params } from "./wire";

const SLACK_FILE_HOSTS = ["slack.com", "slack-files.com"] as const;

export const slackHosted = (url: string, apiUrl?: string) => {
  if (!URL.canParse(url)) {
    return false;
  }
  const { hostname, origin, protocol } = new URL(url);
  if (
    apiUrl !== undefined &&
    URL.canParse(apiUrl) &&
    origin === new URL(apiUrl).origin
  ) {
    return true;
  }
  return (
    protocol === "https:" &&
    SLACK_FILE_HOSTS.some(
      (host) => hostname === host || hostname.endsWith(`.${host}`)
    )
  );
};

export interface FileDeps {
  readonly apiUrl?: string;
  readonly call: <A, I>(
    method: SlackMethod,
    params: Params,
    schema: Schema.Schema<A, I>
  ) => Effect.Effect<{ readonly result: A }, ChatWriteError>;
  readonly http: HttpClient.HttpClient;
  readonly token: Redacted.Redacted;
}

const unreachable = () => new Transient({ reason: "slack file unreachable" });
const notReturned = () =>
  new Rejected({ reason: "Slack didn't return this file" });

export const makeFiles = ({ apiUrl, call, http, token }: FileDeps) => {
  const signedGet = (url: string) =>
    slackHosted(url, apiUrl)
      ? Effect.succeed(
          HttpClientRequest.get(url).pipe(
            HttpClientRequest.bearerToken(Redacted.value(token))
          )
        )
      : Effect.fail(
          new Rejected({ reason: "This file isn't stored in Slack" })
        );

  const download = (url: string): Effect.Effect<string, ChatWriteError> =>
    signedGet(url).pipe(
      Effect.flatMap(http.execute),
      Effect.flatMap(
        (response): Effect.Effect<string, Rejected | ResponseError> =>
          response.status >= 200 && response.status < 300
            ? response.text
            : Effect.fail(notReturned())
      ),
      Effect.catchTags({
        RequestError: () => Effect.fail(unreachable()),
        ResponseError: () => Effect.fail(unreachable()),
      })
    );

  const fileUrl = (fileId: ExternalId, variant: "thumb" | "full") =>
    Effect.map(call("files.info", { file: fileId }, FileInfo), ({ result }) =>
      Option.fromNullable(
        variant === "thumb"
          ? (result.file.thumb_480 ??
              result.file.thumb_360 ??
              result.file.thumb_video ??
              result.file.url_private)
          : result.file.url_private
      )
    );

  const fileStream: ChatSession["fileStream"] = (fileId, variant, range) =>
    Effect.gen(function* () {
      const url = yield* fileUrl(fileId, variant);
      if (Option.isNone(url)) {
        return yield* new Rejected({ reason: "This file has no download" });
      }
      const signed = yield* signedGet(url.value);
      const request =
        range === undefined
          ? signed
          : HttpClientRequest.setHeader(signed, "range", range);
      const response = yield* http
        .execute(request)
        .pipe(Effect.mapError(unreachable));
      if (response.status < 200 || response.status >= 300) {
        return yield* notReturned();
      }
      const length = Number(response.headers["content-length"]);
      return {
        bytes: response.stream.pipe(
          Stream.mapError(
            () => new Transient({ reason: "slack file stream failed" })
          )
        ),
        contentLength: Number.isInteger(length) && length >= 0 ? length : null,
        contentRange:
          response.status === 206
            ? (response.headers["content-range"] ?? null)
            : null,
        contentType: response.headers["content-type"] ?? null,
      };
    });

  return { download, fileStream };
};
