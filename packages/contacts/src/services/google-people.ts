import {
  type AuthRevoked,
  RateLimited,
  Transient,
} from "@avazal/google-sync/errors";
import { authorizedClient, retryAfter } from "@avazal/google-sync/google-api";
import type { MailAccountId } from "@avazal/mail/account";
import { MailTokens } from "@avazal/mail/mail-tokens";
import {
  HttpClient,
  HttpClientRequest,
  type HttpClientResponse,
} from "@effect/platform";
import {
  Config,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Schema,
} from "effect";
import { GooglePerson } from "../domain/people-merge";
import type { PeopleSource } from "../repositories/people";

const PAGE_SIZE = 1000;
const DEFAULT_RETRY_AFTER = Duration.seconds(30);
const RATE_LIMIT_REASONS = new Set([
  "RATE_LIMIT_EXCEEDED",
  "RESOURCE_EXHAUSTED",
  "rateLimitExceeded",
  "userRateLimitExceeded",
]);

/* otherContacts only accepts names, emailAddresses, phoneNumbers and photos. */
const ENDPOINTS: Record<
  PeopleSource,
  { readonly path: string; readonly mask: Record<string, string> }
> = {
  otherContacts: {
    path: "/v1/otherContacts",
    mask: { readMask: "names,emailAddresses,photos" },
  },
  connections: {
    path: "/v1/people/me/connections",
    mask: { personFields: "names,emailAddresses,photos,organizations" },
  },
};

export class SyncTokenExpired extends Schema.TaggedError<SyncTokenExpired>()(
  "SyncTokenExpired",
  {}
) {}

export class ContactsRevoked extends Schema.TaggedError<ContactsRevoked>()(
  "ContactsRevoked",
  {}
) {}

export type PeopleError =
  | AuthRevoked
  | ContactsRevoked
  | RateLimited
  | Transient;

export interface PeoplePage {
  readonly nextPageToken: Option.Option<string>;
  readonly nextSyncToken: Option.Option<string>;
  readonly people: readonly GooglePerson[];
}

export interface PeopleProviderShape {
  readonly list: (
    accountId: string,
    source: PeopleSource,
    syncToken: Option.Option<string>,
    pageToken: Option.Option<string>
  ) => Effect.Effect<PeoplePage, PeopleError | SyncTokenExpired>;
}

export class PeopleProvider extends Context.Tag(
  "@avazal/contacts/PeopleProvider"
)<PeopleProvider, PeopleProviderShape>() {}

export class PeopleConfig extends Context.Tag("@avazal/contacts/PeopleConfig")<
  PeopleConfig,
  { readonly apiUrl: string }
>() {}

export const PeopleConfigLive = Layer.effect(
  PeopleConfig,
  Config.all({
    apiUrl: Config.string("GOOGLE_PEOPLE_API_URL").pipe(
      Config.withDefault("https://people.googleapis.com")
    ),
  })
);

const ListResponse = Schema.Struct({
  otherContacts: Schema.optional(Schema.Array(GooglePerson)),
  connections: Schema.optional(Schema.Array(GooglePerson)),
  nextPageToken: Schema.optional(Schema.String),
  nextSyncToken: Schema.optional(Schema.String),
});

const ErrorResponse = Schema.Struct({
  error: Schema.Struct({
    status: Schema.optional(Schema.String),
    details: Schema.optional(
      Schema.Array(Schema.Struct({ reason: Schema.optional(Schema.String) }))
    ),
  }),
});

const reasonOf = (response: HttpClientResponse.HttpClientResponse) =>
  response.json.pipe(
    Effect.flatMap(Schema.decodeUnknown(ErrorResponse)),
    Effect.map(({ error }) => ({
      status: error.status ?? "",
      reasons: (error.details ?? []).flatMap(({ reason }) =>
        reason ? [reason] : []
      ),
    })),
    Effect.orElseSucceed(() => ({ status: "", reasons: [] as string[] }))
  );

const failureOf = (response: HttpClientResponse.HttpClientResponse) =>
  Effect.flatMap(
    reasonOf(response),
    ({
      status,
      reasons,
    }): Effect.Effect<never, PeopleError | SyncTokenExpired> => {
      if (response.status === 410 || reasons.includes("EXPIRED_SYNC_TOKEN")) {
        return new SyncTokenExpired();
      }
      if (
        response.status === 429 ||
        [status, ...reasons].some((reason) => RATE_LIMIT_REASONS.has(reason))
      ) {
        return Effect.flatMap(
          retryAfter(response.headers["retry-after"], DEFAULT_RETRY_AFTER),
          (delay) => new RateLimited({ retryAfter: delay })
        );
      }
      if (response.status === 403) {
        return new ContactsRevoked();
      }
      return new Transient({ reason: `people responded ${response.status}` });
    }
  );

export const GooglePeopleLive = Layer.effect(
  PeopleProvider,
  Effect.gen(function* () {
    const config = yield* PeopleConfig;
    const http = yield* HttpClient.HttpClient;
    const tokens = yield* MailTokens;

    const authorized = authorizedClient(http, tokens, "people");

    return PeopleProvider.of({
      list: (accountId, source, syncToken, pageToken) =>
        Effect.gen(function* () {
          const endpoint = ENDPOINTS[source];
          const response = yield* authorized(
            accountId as MailAccountId,
            HttpClientRequest.get(`${config.apiUrl}${endpoint.path}`).pipe(
              HttpClientRequest.setUrlParams({
                ...endpoint.mask,
                pageSize: String(PAGE_SIZE),
                requestSyncToken: "true",
                ...Option.match(syncToken, {
                  onNone: () => ({}),
                  onSome: (token) => ({ syncToken: token }),
                }),
                ...Option.match(pageToken, {
                  onNone: () => ({}),
                  onSome: (token) => ({ pageToken: token }),
                }),
              })
            )
          );
          if (response.status >= 300) {
            return yield* failureOf(response);
          }
          const page = yield* response.json.pipe(
            Effect.flatMap(Schema.decodeUnknown(ListResponse)),
            Effect.mapError(
              () => new Transient({ reason: "people response unreadable" })
            )
          );
          return {
            people: page.otherContacts ?? page.connections ?? [],
            nextPageToken: Option.fromNullable(page.nextPageToken),
            nextSyncToken: Option.fromNullable(page.nextSyncToken),
          };
        }).pipe(
          Effect.withSpan("PeopleProvider.list"),
          Effect.annotateLogs({ accountId, source })
        ),
    });
  })
);
