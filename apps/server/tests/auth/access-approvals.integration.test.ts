import { expect } from "bun:test";
import { USAGE_FEATURES } from "@avazal/schema/billing";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option, Redacted } from "effect";
import { makeAutumnFake } from "../../scripts/e2e/stack-autumn-fake";
import { AccessApprovals } from "../../src/billing/access-approvals";
import { ApiHarness } from "../api-client";
import { signUpAsOwner } from "../worker/worker-harness";
import { approvalsWith, featuresOf } from "./autumn-approvals";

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

  it.effect("approving a workspace twice grants once", () =>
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
        first: [...USAGE_FEATURES, "gmail"],
        second: [],
      });
      expect(yield* featuresOf(autumn, owner.organizationId)).toEqual([
        ...USAGE_FEATURES,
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
