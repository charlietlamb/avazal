import { HarnessKeys } from "@avazal/agents/repositories/harness-keys";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { RunControl } from "@avazal/agents/services/run-control";
import { CurrentMember } from "@avazal/schema/principal";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { openPage } from "../page";
import { requireRunSource } from "../reach";

export const PublicRunsLive = HttpApiBuilder.group(
  PublicApi,
  "runs",
  (handlers) =>
    Effect.gen(function* () {
      const store = yield* RunStore;
      const control = yield* RunControl;
      const keys = yield* HarnessKeys;
      return handlers
        .handle("list", ({ payload }) =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            const pager = yield* openPage("runs.list", payload);
            const runs = yield* store.list(member);
            const credentials = yield* keys.list(member);
            return {
              ...pager.slice(runs, {
                key: (run) => [run.updatedAt.getTime(), run.id],
                order: ["desc", "asc"],
              }),
              credentials,
            };
          })
        )
        .handle("get", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            control.snapshot(member, payload.runId)
          )
        )
        .handle("start", ({ payload }) =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            yield* requireRunSource(member, payload);
            return yield* control.start(member, payload);
          })
        )
        .handle("send", ({ payload: { runId, ...message } }) =>
          Effect.flatMap(CurrentMember, (member) =>
            control.send(member, runId, message)
          )
        )
        .handle("answer", ({ payload: { runId, ...answer } }) =>
          Effect.flatMap(CurrentMember, (member) =>
            control.answer(member, runId, answer)
          )
        );
    })
);
