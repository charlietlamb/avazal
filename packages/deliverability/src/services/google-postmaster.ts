import type { MailAccountId } from "@avazal/mail/account";
import { MailTokens } from "@avazal/mail/mail-tokens";
import {
  HttpClient,
  HttpClientRequest,
  type HttpClientResponse,
} from "@effect/platform";
import { Effect, Layer, Option, Redacted, Schema } from "effect";
import type {
  Compliance,
  MetricDefinition,
  PostmasterStat,
} from "../domain/postmaster";
import {
  PostmasterForbidden,
  PostmasterProvider,
  PostmasterReauth,
  PostmasterScopeMissing,
  PostmasterUnavailable,
  type VerificationState,
} from "../ports/postmaster";
import { PostmasterConfig } from "./postmaster-config";

const SCOPE_INSUFFICIENT = "ACCESS_TOKEN_SCOPE_INSUFFICIENT";

const GoogleDate = Schema.Struct({
  year: Schema.Number,
  month: Schema.Number,
  day: Schema.Number,
});

const DomainResponse = Schema.Struct({
  verificationState: Schema.optional(Schema.String),
});

const TokenResponse = Schema.Struct({ token: Schema.String });

const StatsResponse = Schema.Struct({
  domainStats: Schema.optionalWith(
    Schema.Array(
      Schema.Struct({
        metric: Schema.String,
        date: Schema.optional(GoogleDate),
        value: Schema.Struct({
          intValue: Schema.optional(Schema.String),
          doubleValue: Schema.optional(Schema.Number),
          floatValue: Schema.optional(Schema.Number),
        }),
      })
    ),
    { default: () => [] }
  ),
  nextPageToken: Schema.optional(Schema.String),
});

const ComplianceResponse = Schema.Struct({
  complianceData: Schema.optional(
    Schema.Struct({
      deliverabilityStatusVerdict: Schema.optional(
        Schema.Struct({
          state: Schema.optional(
            Schema.Struct({ status: Schema.optional(Schema.String) })
          ),
          reason: Schema.optional(Schema.String),
        })
      ),
    })
  ),
});

const ErrorResponse = Schema.Struct({
  error: Schema.Struct({
    message: Schema.optional(Schema.String),
    details: Schema.optionalWith(
      Schema.Array(Schema.Struct({ reason: Schema.optional(Schema.String) })),
      { default: () => [] }
    ),
  }),
});

const decodeError = Schema.decodeUnknownOption(Schema.parseJson(ErrorResponse));

const toDate = (date: typeof GoogleDate.Type) =>
  `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;

const fromIsoDate = (iso: string) => {
  const [year, month, day] = iso.split("-").map(Number);
  return { year, month, day };
};

const verificationOf = (state: string | undefined): VerificationState =>
  state === "VERIFIED" ? "verified" : "unverified";

const numberOf = (value: {
  readonly doubleValue?: number | undefined;
  readonly floatValue?: number | undefined;
  readonly intValue?: string | undefined;
}) => value.doubleValue ?? value.floatValue ?? Number(value.intValue ?? 0);

const complianceOf = (
  response: typeof ComplianceResponse.Type
): Compliance | undefined => {
  const verdict = response.complianceData?.deliverabilityStatusVerdict;
  const status = verdict?.state?.status;
  if (status === "COMPLIANT") {
    return { state: "compliant" };
  }
  if (status === "NEEDS_WORK") {
    return {
      state: "needs_work",
      ...(verdict?.reason ? { reason: verdict.reason } : {}),
    };
  }
  return;
};

export const GooglePostmasterLive = Layer.effect(
  PostmasterProvider,
  Effect.gen(function* () {
    const config = yield* PostmasterConfig;
    const http = yield* HttpClient.HttpClient;
    const tokens = yield* MailTokens;
    const api = `${config.apiUrl}/v2`;

    const unavailable = (reason: string) =>
      new PostmasterUnavailable({ reason });

    const send = (
      request: HttpClientRequest.HttpClientRequest,
      token: Redacted.Redacted<string>
    ) =>
      http
        .execute(HttpClientRequest.bearerToken(request, Redacted.value(token)))
        .pipe(Effect.mapError(() => unavailable("postmaster request failed")));

    const tokenOf = (
      lookup: (
        accountId: MailAccountId
      ) => ReturnType<typeof tokens.accessToken>,
      accountId: MailAccountId
    ) =>
      lookup(accountId).pipe(
        Effect.catchTags({
          AuthRevoked: () => Effect.fail(new PostmasterReauth()),
          Transient: (error) => Effect.fail(unavailable(error.reason)),
        })
      );

    const authorized = (
      accountId: MailAccountId,
      request: HttpClientRequest.HttpClientRequest
    ) =>
      Effect.gen(function* () {
        const first = yield* send(
          request,
          yield* tokenOf(tokens.accessToken, accountId)
        );
        if (first.status !== 401) {
          return first;
        }
        const retried = yield* send(
          request,
          yield* tokenOf(tokens.refreshAccessToken, accountId)
        );
        return retried.status === 401 ? yield* new PostmasterReauth() : retried;
      });

    const body = (response: HttpClientResponse.HttpClientResponse) =>
      response.text.pipe(
        Effect.mapError(() => unavailable("postmaster body unread"))
      );

    const decoded = <A, I>(
      schema: Schema.Schema<A, I>,
      response: HttpClientResponse.HttpClientResponse
    ) =>
      Effect.flatMap(body(response), (text) =>
        Schema.decodeUnknown(Schema.parseJson(schema))(text).pipe(
          Effect.mapError(() => unavailable("postmaster response undecodable"))
        )
      );

    const refused = (response: HttpClientResponse.HttpClientResponse) =>
      Effect.gen(function* () {
        const text = yield* body(response);
        const parsed = decodeError(text);
        const reasons = Option.match(parsed, {
          onNone: (): readonly (string | undefined)[] => [],
          onSome: (error) => error.error.details.map((detail) => detail.reason),
        });
        if (response.status === 403) {
          yield* Effect.logWarning("postmaster refused").pipe(
            Effect.annotateLogs({
              reasons: reasons.filter(Boolean).join(","),
              message: Option.match(parsed, {
                onNone: () => "",
                onSome: (error) => error.error.message ?? "",
              }),
            })
          );
          return yield* reasons.includes(SCOPE_INSUFFICIENT)
            ? new PostmasterScopeMissing()
            : new PostmasterForbidden();
        }
        return yield* unavailable(`postmaster returned ${response.status}`);
      });

    const domainPath = (domain: string) =>
      `${api}/domains/${encodeURIComponent(domain)}`;

    const getDomain = (accountId: MailAccountId, domain: string) =>
      Effect.gen(function* () {
        const response = yield* authorized(
          accountId,
          HttpClientRequest.get(domainPath(domain))
        );
        if (response.status === 404) {
          return;
        }
        if (response.status >= 400) {
          return yield* refused(response);
        }
        const found = yield* decoded(DomainResponse, response);
        return verificationOf(found.verificationState);
      });

    const statsPage = (
      accountId: MailAccountId,
      domain: string,
      query: {
        readonly dates: readonly string[];
        readonly metrics: readonly MetricDefinition[];
        readonly pageToken: string | undefined;
      }
    ) =>
      Effect.gen(function* () {
        const response = yield* authorized(
          accountId,
          HttpClientRequest.post(
            `${domainPath(domain)}/domainStats:query`
          ).pipe(
            HttpClientRequest.bodyUnsafeJson({
              parent: `domains/${domain}`,
              metricDefinitions: query.metrics,
              timeQuery: { dateList: { dates: query.dates.map(fromIsoDate) } },
              aggregationGranularity: "DAILY",
              ...(query.pageToken ? { pageToken: query.pageToken } : {}),
            })
          )
        );
        if (response.status >= 400) {
          return yield* refused(response);
        }
        const page = yield* decoded(StatsResponse, response);
        return {
          stats: page.domainStats.flatMap((stat): PostmasterStat[] =>
            stat.date
              ? [
                  {
                    metric: stat.metric,
                    date: toDate(stat.date),
                    value: numberOf(stat.value),
                  },
                ]
              : []
          ),
          next: page.nextPageToken || undefined,
        };
      });

    return PostmasterProvider.of({
      domain: (accountId, domain) =>
        getDomain(accountId, domain).pipe(
          Effect.withSpan("GooglePostmaster.domain")
        ),
      create: (accountId, domain) =>
        Effect.gen(function* () {
          const response = yield* authorized(
            accountId,
            HttpClientRequest.post(`${api}/domains`).pipe(
              HttpClientRequest.bodyUnsafeJson({ domainId: domain })
            )
          );
          if (response.status === 409) {
            const existing = yield* getDomain(accountId, domain).pipe(
              Effect.catchTag("PostmasterForbidden", () =>
                Effect.succeed(undefined)
              )
            );
            return existing ?? (yield* new PostmasterForbidden());
          }
          if (response.status >= 400) {
            return yield* refused(response);
          }
          const created = yield* decoded(DomainResponse, response);
          return verificationOf(created.verificationState);
        }).pipe(Effect.withSpan("GooglePostmaster.create")),
      verificationToken: (accountId, domain) =>
        Effect.gen(function* () {
          const response = yield* authorized(
            accountId,
            HttpClientRequest.get(
              `${domainPath(domain)}/verificationToken`
            ).pipe(HttpClientRequest.setUrlParam("verificationMethod", "TXT"))
          );
          if (response.status >= 400) {
            return yield* refused(response);
          }
          return (yield* decoded(TokenResponse, response)).token;
        }).pipe(Effect.withSpan("GooglePostmaster.verificationToken")),
      verify: (accountId, domain) =>
        Effect.gen(function* () {
          const response = yield* authorized(
            accountId,
            HttpClientRequest.post(`${domainPath(domain)}:verify`).pipe(
              HttpClientRequest.bodyUnsafeJson({ verificationMethod: "TXT" })
            )
          );
          if (response.status === 400 || response.status === 412) {
            return "unverified" as const;
          }
          if (response.status >= 400) {
            return yield* refused(response);
          }
          return (yield* getDomain(accountId, domain)) ?? "unverified";
        }).pipe(Effect.withSpan("GooglePostmaster.verify")),
      stats: (accountId, domain, { dates, metrics }) =>
        Effect.gen(function* () {
          const stats: PostmasterStat[] = [];
          let pageToken: string | undefined;
          do {
            const page = yield* statsPage(accountId, domain, {
              dates,
              metrics,
              pageToken,
            });
            stats.push(...page.stats);
            pageToken = page.next;
          } while (pageToken !== undefined);
          return stats;
        }).pipe(Effect.withSpan("GooglePostmaster.stats")),
      compliance: (accountId, domain) =>
        Effect.gen(function* () {
          const response = yield* authorized(
            accountId,
            HttpClientRequest.get(`${domainPath(domain)}/complianceStatus`)
          );
          if (response.status === 404) {
            return;
          }
          if (response.status >= 400) {
            return yield* refused(response);
          }
          return complianceOf(yield* decoded(ComplianceResponse, response));
        }).pipe(Effect.withSpan("GooglePostmaster.compliance")),
    });
  })
);
