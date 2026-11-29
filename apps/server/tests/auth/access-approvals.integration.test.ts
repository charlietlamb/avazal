import { expect } from "bun:test";
import { AutumnConfig } from "@avazal/billing/services/autumn-config";
import { it } from "@avazal/testing/effect-test";
import { FetchHttpClient } from "@effect/platform";
import { Effect, Layer, Option, Redacted } from "effect";
import { makeAutumnFake } from "../../scripts/e2e/stack-autumn-fake";
import {
  AccessApprovals,
  AccessApprovalsLive,
} from "../../src/billing/access-approvals";
import { ApiHarness } from "../api-client";
import { signUpAsOwner } from "../worker/worker-harness";

const AUTUMN_URL = "https://autumn.test";

const approvalsWith = (
  secretKey: Option.Option<Redacted.Redacted>,
  autumn: (request: Request) => Promise<Response>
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

const featuresOf = (
  autumn: (request: Request) => Promise<Response>,
  id: string
) =>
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

it.live(ApiHarness, 60_000)("access approvals", (it) => {
  it.effect("find matches a workspace by id, owner email or name", () =>
    Effect.gen(function* () {
      const { owner } = yield* signUpAsOwner("approve-find");
      const found = yield* Effect.flatMap(AccessApprovals, (approvals) =>
        Effect.all([
          approvals.find([owner.organizationId]),
          approvals.find(["approve-find@acme.test"]),
          approvals.find(["nobody@acme.test"]),
        ])
      ).pipe(
        Effect.provide(
          approvalsWith(Option.some(Redacted.make("sk")), makeAutumnFake())
        )
      );
      expect(found.map((matched) => matched.map(({ id }) => id))).toEqual([
        [owner.organizationId],
        [owner.organizationId],
        [],
      ]);
    })
  );

  it.effect("RA-07 approving twice grants once", () =>
    Effect.gen(function* () {
      const { owner } = yield* signUpAsOwner("approve-twice");
      const autumn = makeAutumnFake();
      const granted = yield* Effect.flatMap(AccessApprovals, (approvals) =>
        Effect.gen(function* () {
          const [workspace] = yield* approvals.find([owner.organizationId]);
          if (workspace === undefined) {
            return yield* Effect.dieMessage("workspace not found");
          }
          const first = yield* approvals.approve(workspace, ["gmail"]);
          const second = yield* approvals.approve(workspace, ["gmail"]);
          return { first, second };
        })
      ).pipe(
        Effect.provide(approvalsWith(Option.some(Redacted.make("sk")), autumn))
      );

      expect(granted).toEqual({
        first: ["emails", "classifications", "drafts", "gmail"],
        second: [],
      });
      expect(yield* featuresOf(autumn, owner.organizationId)).toEqual([
        "emails",
        "classifications",
        "drafts",
        "gmail",
      ]);
    })
  );

  it.effect("without an Autumn key approval fails and grants nothing", () =>
    Effect.gen(function* () {
      const { owner } = yield* signUpAsOwner("approve-off");
      const failed = yield* Effect.flatMap(AccessApprovals, (approvals) =>
        approvals.approve(
          { id: owner.organizationId, name: "Off", email: null },
          []
        )
      ).pipe(
        Effect.flip,
        Effect.provide(
          approvalsWith(Option.none(), () =>
            Promise.reject(new Error("Autumn was called"))
          )
        )
      );
      expect(failed._tag).toBe("ApprovalsUnavailable");
    })
  );
});
