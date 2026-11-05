import type { FileSource } from "@avazal/chat/changes";
import type { ChatSession, FileVariant } from "@avazal/chat/chat-provider";
import { type ChatWriteError, Rejected } from "@avazal/chat/errors";
import { Transient } from "@avazal/google-sync/errors";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { type HttpClient, HttpClientRequest } from "@effect/platform";
import type { ResponseError } from "@effect/platform/HttpClientError";
import { Effect, Option, Redacted, type Schema } from "effect";
import { FileInfo } from "./schemas/responses";
import { type Fetched, type FetchPlan, fetchFile } from "./slack-file-fetch";
import type { SlackMethod } from "./tiers";
import { type Params, REQUEST_TIMEOUT } from "./wire";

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
  const signedGet = (
    url: string
  ): Effect.Effect<HttpClientRequest.HttpClientRequest, Rejected> =>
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
      }),
      Effect.timeoutFail({
        duration: REQUEST_TIMEOUT,
        onTimeout: () => new Transient({ reason: "slack file timed out" }),
      })
    );

  const lookedUpUrl = (fileId: ExternalId, variant: FileVariant) =>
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

  const storedUrl = (source: FileSource | undefined, variant: FileVariant) =>
    Option.fromNullable(
      variant === "thumb" ? (source?.thumbUrl ?? source?.url) : source?.url
    ).pipe(Option.filter((url) => slackHosted(url, apiUrl)));

  const fetchFrom = (
    url: string,
    range: string | undefined,
    plan: FetchPlan
  ): Effect.Effect<Fetched, ChatWriteError> =>
    Effect.flatMap(signedGet(url), (signed) =>
      fetchFile(
        http,
        range === undefined
          ? signed
          : HttpClientRequest.setHeader(signed, "range", range),
        plan
      )
    );

  const fileStream: ChatSession["fileStream"] = (
    fileId,
    variant,
    { mimeType, range, source }
  ) =>
    Effect.gen(function* () {
      const plan: FetchPlan = {
        expectHtml:
          variant === "full" && (mimeType ?? "").startsWith("text/html"),
      };
      const stored = storedUrl(source, variant);
      if (Option.isSome(stored)) {
        const fetched = yield* fetchFrom(stored.value, range, plan);
        yield* Effect.annotateCurrentSpan("stored", fetched._tag);
        if (fetched._tag === "Served") {
          return fetched.body;
        }
      }
      const url = yield* lookedUpUrl(fileId, variant);
      if (Option.isNone(url)) {
        return yield* new Rejected({ reason: "This file has no download" });
      }
      const fetched = yield* fetchFrom(url.value, range, plan);
      yield* Effect.annotateCurrentSpan("lookedUp", fetched._tag);
      return fetched._tag === "Served" ? fetched.body : yield* notReturned();
    }).pipe(
      Effect.withSpan("SlackFiles.fileStream", {
        attributes: { fileId, variant, ranged: range !== undefined },
      })
    );

  return { download, fileStream };
};
