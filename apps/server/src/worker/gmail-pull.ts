import { NotifyMailbox } from "@avazal/mail/services/sync/notify-mailbox";
import {
  HttpClient,
  HttpClientRequest,
  HttpClientResponse,
} from "@effect/platform";
import {
  Array as Arr,
  Clock,
  Config,
  Context,
  Effect,
  Layer,
  LogLevel,
  Option,
  Redacted,
  Ref,
  Schedule,
  Schema,
} from "effect";
import { importPKCS8, SignJWT } from "jose";
import { decodeGmailNotification } from "../adapters/gmail-notification";
import { keepRunning } from "./keep-running";

const PUBSUB_SCOPE = "https://www.googleapis.com/auth/pubsub";
const TOKEN_MARGIN_MS = 60_000;
const PULL_BATCH = 10;
const RETRY_DELAY = "5 seconds";

const ServiceAccount = Schema.parseJson(
  Schema.Struct({
    client_email: Schema.String,
    private_key: Schema.Redacted(Schema.String),
    token_uri: Schema.String,
  })
);

const AccessToken = Schema.Struct({
  access_token: Schema.String,
  expires_in: Schema.Number,
});

const PullResponse = Schema.Struct({
  receivedMessages: Schema.optionalWith(
    Schema.Array(
      Schema.Struct({
        ackId: Schema.String,
        message: Schema.Struct({ data: Schema.String }),
      })
    ),
    { default: () => [] }
  ),
});

interface GmailPullConfigShape {
  readonly apiUrl: string;
  readonly credentials: Redacted.Redacted<string>;
  readonly subscription: string;
}

export class GmailPullConfig extends Context.Tag(
  "@avazal/server/GmailPullConfig"
)<GmailPullConfig, Option.Option<GmailPullConfigShape>>() {}

export const GmailPullConfigLive = Layer.effect(
  GmailPullConfig,
  Config.option(
    Config.all({
      subscription: Config.string("GMAIL_PULL_SUBSCRIPTION"),
      credentials: Config.redacted("GMAIL_PULL_CREDENTIALS"),
      apiUrl: Config.string("PUBSUB_API_URL").pipe(
        Config.withDefault("https://pubsub.googleapis.com")
      ),
    })
  ).pipe(
    Config.map(
      Option.filter(
        (config) =>
          config.subscription.trim().length > 0 &&
          Redacted.value(config.credentials).trim().length > 0
      )
    )
  )
);

const tokenSource = (credentials: Redacted.Redacted<string>) =>
  Effect.gen(function* () {
    const http = yield* HttpClient.HttpClient;
    const account = yield* Schema.decodeUnknown(ServiceAccount)(
      Redacted.value(credentials)
    );
    const key = yield* Effect.promise(() =>
      importPKCS8(Redacted.value(account.private_key), "RS256")
    );
    const cache = yield* Ref.make<{ token: string; expiresAt: number }>({
      token: "",
      expiresAt: 0,
    });
    return Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      const cached = yield* Ref.get(cache);
      if (cached.expiresAt - TOKEN_MARGIN_MS > now) {
        return cached.token;
      }
      const assertion = yield* Effect.promise(() =>
        new SignJWT({ scope: PUBSUB_SCOPE })
          .setProtectedHeader({ alg: "RS256" })
          .setIssuer(account.client_email)
          .setAudience(account.token_uri)
          .setIssuedAt(Math.floor(now / 1000))
          .setExpirationTime(Math.floor(now / 1000) + 3600)
          .sign(key)
      );
      const granted = yield* http
        .execute(
          HttpClientRequest.post(account.token_uri).pipe(
            HttpClientRequest.bodyUrlParams({
              grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
              assertion,
            })
          )
        )
        .pipe(
          Effect.flatMap(HttpClientResponse.filterStatusOk),
          Effect.flatMap(HttpClientResponse.schemaBodyJson(AccessToken))
        );
      yield* Ref.set(cache, {
        token: granted.access_token,
        expiresAt: now + granted.expires_in * 1000,
      });
      return granted.access_token;
    });
  });

const pullLoop = (config: GmailPullConfigShape) =>
  Effect.gen(function* () {
    const http = yield* HttpClient.HttpClient;
    const notify = yield* NotifyMailbox;
    const token = yield* tokenSource(config.credentials);
    const endpoint = `${config.apiUrl}/v1/${config.subscription}`;
    const post = (action: string, body: unknown) =>
      Effect.flatMap(token, (bearer) =>
        http.execute(
          HttpClientRequest.post(`${endpoint}:${action}`).pipe(
            HttpClientRequest.bearerToken(bearer),
            HttpClientRequest.bodyUnsafeJson(body)
          )
        )
      ).pipe(Effect.flatMap(HttpClientResponse.filterStatusOk));

    const pullOnce = Effect.gen(function* () {
      const { receivedMessages } = yield* post("pull", {
        maxMessages: PULL_BATCH,
      }).pipe(Effect.flatMap(HttpClientResponse.schemaBodyJson(PullResponse)));
      if (receivedMessages.length === 0) {
        return;
      }
      const notifications = receivedMessages.map((received) =>
        decodeGmailNotification(received.message.data)
      );
      const undecodable = notifications.filter(Option.isNone).length;
      if (undecodable > 0) {
        yield* Effect.logWarning("gmail pull payload undecodable").pipe(
          Effect.annotateLogs({ undecodable })
        );
      }
      yield* Effect.forEach(Arr.getSomes(notifications), notify.notify, {
        discard: true,
      });
      yield* post("acknowledge", {
        ackIds: receivedMessages.map((received) => received.ackId),
      });
    });

    yield* Effect.logInfo("gmail pull subscriber started");
    return yield* pullOnce.pipe(
      Effect.tapError((error) =>
        Effect.logWarning("gmail pull failed").pipe(
          Effect.annotateLogs({ reason: String(error) })
        )
      ),
      Effect.retry(Schedule.spaced(RETRY_DELAY)),
      Effect.forever
    );
  });

export const GmailPullLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const config = yield* GmailPullConfig;
    if (Option.isNone(config)) {
      return yield* Effect.logInfo("gmail pull subscriber disabled");
    }
    yield* Effect.forkScoped(
      pullLoop(config.value).pipe(
        keepRunning("gmail pull subscriber restarting", LogLevel.Error),
        Effect.repeat(Schedule.spaced(RETRY_DELAY))
      )
    );
  })
);
