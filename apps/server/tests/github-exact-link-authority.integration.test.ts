import { expect } from "bun:test";
import { githubMergeFact } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { apiWithoutWorker } from "./api-client";
import { exactLinkFixture } from "./github-exact-link-fixture";

it.live(apiWithoutWorker(), 60_000)(
  "offline GitHub exact link authority",
  (it) => {
    it.effect(
      "matches across the workspace before policy and fails closed without authority",
      () =>
        Effect.scoped(
          Effect.gen(function* () {
            const f = yield* exactLinkFixture(702_004);
            const selection = yield* f.selection("policy");
            expect(
              (yield* f.store.admitVerifiedNative(f.event, selection))._tag
            ).toBe("Admitted");
            const claim = yield* f.claim("policy");
            const [inside, outside] = f.items;
            const [insideKey, outsideKey] = f.keys;
            f.project.eligible.set(selection.ruleId, inside);
            f.project.prose = insideKey;
            const reads = f.reads.length;
            expect(yield* f.evaluate(claim, false)).toBeNull();
            expect(f.reads).toHaveLength(reads);
            f.project.deny = true;
            expect(yield* f.evaluate(claim)).toBeNull();
            expect(f.reads).toHaveLength(reads);
            f.project.deny = false;
            f.project.providerMismatch = true;
            expect(yield* f.evaluate(claim)).toBeNull();
            expect(f.project.policyChecks).toBe(0);
            f.project.providerMismatch = false;
            f.project.prose = `${insideKey} and __${outsideKey}__`;
            expect(yield* f.evaluate(claim)).toBeNull();
            expect(f.project.policyChecks).toBe(0);
            f.project.prose = outsideKey;
            expect(yield* f.evaluate(claim)).toBeNull();
            expect(f.project.policyChecks).toBe(1);
            expect(f.project.lockChecks).toBe(0);
            expect(
              yield* f.development.read(f.organizationId, inside)
            ).toBeUndefined();
            expect(
              yield* f.development.read(f.organizationId, outside)
            ).toBeUndefined();
            expect(yield* f.receipts).toEqual([]);
          })
        )
    );

    it.effect("rejects a fact changed after provider verification", () =>
      Effect.scoped(
        Effect.gen(function* () {
          const f = yield* exactLinkFixture(702_005);
          const selection = yield* f.selection("fact");
          expect(
            (yield* f.store.admitVerifiedNative(f.event, selection))._tag
          ).toBe("Admitted");
          const claim = yield* f.claim("fact");
          const write = yield* f.prepare(claim);
          yield* Effect.promise(() =>
            f.db
              .update(githubMergeFact)
              .set({ pullRequestNumber: 8 })
              .where(eq(githubMergeFact.organizationId, f.organizationId))
          );
          expect(yield* Effect.promise(() => f.db.transaction(write))).toBe(
            "stale"
          );
          expect(
            yield* f.development.read(f.organizationId, f.items[0])
          ).toBeUndefined();
          expect(yield* f.receipts).toEqual([]);
        })
      )
    );
  }
);
