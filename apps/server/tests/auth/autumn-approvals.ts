import { AutumnConfig } from "@avazal/billing/services/autumn-config";
import { FetchHttpClient } from "@effect/platform";
import { Effect, Layer, Option, Redacted } from "effect";
import { makeAutumnFake } from "../../scripts/e2e/stack-autumn-fake";
import { AccessApprovalsLive } from "../../src/billing/access-approvals";

const AUTUMN_URL = "https://autumn.test";

export type AutumnFetch = (request: Request) => Promise<Response>;

export const approvalsWith = (
  secretKey: Option.Option<Redacted.Redacted>,
  autumn: AutumnFetch
) =>
  AccessApprovalsLive.pipe(
    Layer.provide(
      Layer.mergeAll(
        FetchHttpClient.layer.pipe(
          Layer.provide(
            Layer.succeed(
              FetchHttpClient.Fetch,
              Object.assign(
                (input: RequestInfo | URL, init?: RequestInit) =>
                  autumn(new Request(input, init)),
                { preconnect: fetch.preconnect }
              )
            )
          )
        ),
        Layer.succeed(AutumnConfig, { apiUrl: AUTUMN_URL, secretKey })
      )
    )
  );

export const fakeAutumn = () => {
  const autumn = makeAutumnFake();
  return {
    autumn,
    approvals: approvalsWith(Option.some(Redacted.make("sk")), autumn),
  };
};

export const featuresOf = (autumn: AutumnFetch, id: string) =>
  Effect.promise(async () => {
    const response = await autumn(
      new Request(`${AUTUMN_URL}/v1/customers`, {
        method: "POST",
        body: JSON.stringify({ id }),
      })
    );
    const body: { readonly features: Record<string, unknown> } =
      await response.json();
    return Object.keys(body.features);
  });
