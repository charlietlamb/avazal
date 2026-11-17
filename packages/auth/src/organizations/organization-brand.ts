import { optionalRedacted } from "@avazal/config";
import {
  HttpClient,
  HttpClientRequest,
  HttpClientResponse,
} from "@effect/platform";
import { Context, Duration, Effect, Layer, Option, Redacted } from "effect";
import {
  BrandResponse,
  type WorkspaceBrand,
  workspaceBrand,
} from "./brand-profile";

const API_URL = "https://api.context.dev/v1/brand/retrieve";
const LOOKUP_DEADLINE = Duration.seconds(60);
const REQUEST_TIMEOUT = Duration.seconds(75);

export interface OrganizationBrandShape {
  readonly lookup: (
    domain: string
  ) => Effect.Effect<Option.Option<WorkspaceBrand>>;
}

export class OrganizationBrand extends Context.Tag(
  "@avazal/auth/OrganizationBrand"
)<OrganizationBrand, OrganizationBrandShape>() {}

export const OrganizationBrandLive = Layer.effect(
  OrganizationBrand,
  Effect.gen(function* () {
    const apiKey = yield* optionalRedacted("CONTEXT_API_KEY");
    if (Option.isNone(apiKey)) {
      yield* Effect.logWarning(
        "Context.dev is not configured, workspaces are not branded"
      );
      return OrganizationBrand.of({ lookup: () => Effect.succeedNone });
    }
    const http = (yield* HttpClient.HttpClient).pipe(HttpClient.filterStatusOk);

    const lookup = (domain: string) =>
      HttpClientRequest.post(API_URL).pipe(
        HttpClientRequest.bearerToken(Redacted.value(apiKey.value)),
        HttpClientRequest.bodyUnsafeJson({
          type: "by_domain",
          domain,
          timeoutOpts: {
            milliseconds: Duration.toMillis(LOOKUP_DEADLINE),
            behavior: "return-partial",
          },
        }),
        http.execute,
        Effect.flatMap(HttpClientResponse.schemaBodyJson(BrandResponse)),
        Effect.timeout(REQUEST_TIMEOUT),
        Effect.map((response) => Option.fromNullable(workspaceBrand(response))),
        Effect.catchAll((error) =>
          Effect.logWarning("workspace brand lookup failed").pipe(
            Effect.annotateLogs({ reason: String(error) }),
            Effect.as(Option.none<WorkspaceBrand>())
          )
        ),
        Effect.withSpan("OrganizationBrand.lookup"),
        Effect.annotateLogs({ domain })
      );

    return OrganizationBrand.of({ lookup });
  })
);
