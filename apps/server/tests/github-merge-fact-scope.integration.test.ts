import { expect } from "bun:test";
import {
  workCompletion,
  workDevelopment,
  workDevelopmentSuggestion,
} from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Tracer } from "effect";
import { apiWithoutWorker } from "./api-client";
import { fixture, pull } from "./github-merge-facts-fixture";

it.live(apiWithoutWorker(), 60_000)("GitHub merge fact scope", (it) => {
  it.effect("leaves fact recording off unless explicitly enabled", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const f = yield* fixture(701_006, { factsEnabled: false });
        const delivery = yield* f.send(77);
        yield* f.worker.process(delivery);
        expect((yield* f.inbox(delivery))?.reconciledAt).toBeInstanceOf(Date);
        expect(yield* f.read).toEqual([]);
        expect(f.reads).toEqual([]);
      })
    )
  );

  it.effect(
    "records separate merges without projecting open, reopen, deployment, comment or task state",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const f = yield* fixture(701_007);
          const first = yield* f.send(77);
          const parentTracer = yield* Effect.tracer;
          const spans: Tracer.Span[] = [];
          const tracer = Tracer.make({
            context: parentTracer.context,
            span: (...args) => {
              const span = parentTracer.span(...args);
              spans.push(span);
              return span;
            },
          });
          yield* f.worker.process(first).pipe(Effect.withTracer(tracer));
          const process = spans.find(
            ({ name }) => name === "GithubReconciliation.process"
          );
          expect(process?.attributes.get("queueAgeMs")).toBeGreaterThanOrEqual(
            0
          );
          expect(process?.attributes.get("attempt")).toBe(1);
          expect(process?.attributes.get("mergeFactsEnabled")).toBe(true);
          const stages = [
            "GithubInbox.claim",
            "GithubMergeFacts.recordDelivery",
            "GitHubDevelopment.readPullByRepositoryId",
            "GithubMergeFact.record",
            "GithubReconciliation.refreshScope",
            "GithubInbox.settle",
          ];
          for (const name of stages) {
            expect(spans.find((span) => span.name === name)?.status._tag).toBe(
              "Ended"
            );
          }
          expect(
            JSON.stringify(spans.flatMap(({ attributes }) => [...attributes]))
          ).not.toContain("private");

          const nonMerges = yield* Effect.all([
            f.send(77, {
              action: "opened",
              pr: pull(77, { merged: false, state: "open" }),
            }),
            f.send(77, {
              action: "reopened",
              pr: pull(77, { merged: false, state: "open" }),
            }),
            f.send(77, { event: "deployment_status", action: "success" }),
            f.send(77, { event: "issue_comment", action: "created" }),
            f.send(77, { event: "push" }),
          ]);
          yield* Effect.forEach(nonMerges, f.worker.process);
          expect(
            (yield* f.read).map(({ pullRequestId }) => pullRequestId)
          ).toEqual(["770"]);
          expect(f.reads.filter((path) => path.includes("/pulls/"))).toEqual([
            "/repos/fixture/repo-77/pulls/7",
          ]);

          const revert = yield* f.send(77, {
            pr: pull(77, { id: 771, number: 8, title: "Revert previous PR" }),
          });
          yield* f.worker.process(revert);
          expect(
            (yield* f.read)
              .map(({ pullRequestId, pullRequestNumber }) => [
                pullRequestId,
                pullRequestNumber,
              ])
              .sort()
          ).toEqual([
            ["770", 7],
            ["771", 8],
          ]);

          for (const table of [
            workDevelopment,
            workDevelopmentSuggestion,
            workCompletion,
          ]) {
            expect(
              yield* Effect.promise(() =>
                f.db
                  .select()
                  .from(table)
                  .where(eq(table.organizationId, f.organizationId))
              )
            ).toEqual([]);
          }
        })
      )
  );
});
