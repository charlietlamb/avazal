import { RunStore } from "@avazal/agents/repositories/run-store";
import { RunControl } from "@avazal/agents/services/run-control";
import { RunFeed } from "@avazal/agents/services/run-feed";
import { RunImports } from "@avazal/agents/services/run-imports";
import { encodeEnvelope, RUN_EVENT } from "@avazal/schema/agents/runs/events";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder, HttpServerRequest } from "@effect/platform";
import { Effect, Stream } from "effect";
import { liveStream, sessionCheck, sseResponse } from "../../http/hint-stream";

const RESUME_HEADER = "last-event-id";

const resumeFrom = (
  header: string | undefined,
  after: number | undefined,
  lastSeq: number
) => {
  const fromHeader = Number(header);
  const seq = Math.floor(
    header !== undefined && Number.isFinite(fromHeader)
      ? fromHeader
      : (after ?? 0)
  );
  return Number.isFinite(seq) ? Math.min(Math.max(0, seq), lastSeq) : 0;
};

export const AgentRunsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "agentRuns",
  (handlers) =>
    Effect.gen(function* () {
      const control = yield* RunControl;
      const store = yield* RunStore;
      const feed = yield* RunFeed;
      const imports = yield* RunImports;

      return handlers
        .handle("list", () =>
          CurrentMember.pipe(
            Effect.tap((member) => Effect.forkDaemon(imports.discover(member))),
            Effect.flatMap(store.list),
            Effect.withSpan("AgentRunsApi.list")
          )
        )
        .handle("get", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            control.snapshot(member, path.runId)
          ).pipe(
            Effect.withSpan("AgentRunsApi.get"),
            Effect.annotateLogs({ runId: path.runId })
          )
        )
        .handle("start", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            control.start(member, payload)
          ).pipe(
            Effect.withSpan("AgentRunsApi.start"),
            Effect.annotateLogs({ connectionId: payload.connectionId })
          )
        )
        .handle("send", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            control.send(member, path.runId, payload)
          ).pipe(
            Effect.withSpan("AgentRunsApi.send"),
            Effect.annotateLogs({ runId: path.runId })
          )
        )
        .handle("answer", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            control.answer(member, path.runId, payload)
          ).pipe(
            Effect.withSpan("AgentRunsApi.answer"),
            Effect.annotateLogs({ runId: path.runId })
          )
        )
        .handle("cancel", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            control.cancel(member, path.runId)
          ).pipe(
            Effect.withSpan("AgentRunsApi.cancel"),
            Effect.annotateLogs({ runId: path.runId })
          )
        )
        .handle("events", ({ path, urlParams }) =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            const { run } = yield* control.snapshot(member, path.runId);
            const request = yield* HttpServerRequest.HttpServerRequest;
            const sessionState = yield* sessionCheck(member);
            const after = resumeFrom(
              request.headers[RESUME_HEADER],
              urlParams.after,
              run.lastSeq
            );
            const body = Stream.unwrapScoped(
              Effect.map(
                feed.follow(member.organizationId, run.id, after),
                (envelopes) =>
                  liveStream(
                    envelopes.pipe(
                      Stream.map(
                        (envelope) =>
                          `id: ${envelope.seq}\nevent: ${RUN_EVENT}\ndata: ${encodeEnvelope(envelope)}`
                      )
                    ),
                    sessionState
                  )
              )
            );
            return yield* sseResponse(body, sessionState);
          }).pipe(
            Effect.withSpan("AgentRunsApi.events"),
            Effect.annotateLogs({ runId: path.runId })
          )
        );
    })
);
