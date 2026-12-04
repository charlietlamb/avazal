import { Database } from "@avazal/db/client";
import type { ExternalSession, Requester } from "@avazal/harnesses/harness";
import type { HarnessId } from "@avazal/harnesses/schema/harness";
import { isFinal } from "@avazal/harnesses/schema/run-state";
import type { Member } from "@avazal/schema/principal";
import { Clock, Context, Duration, Effect, Layer, Option, Ref } from "effect";
import { Connections, type Resolved } from "../repositories/connections";
import { requesterOf } from "../repositories/requesters";
import { type RunRow, stateOf } from "../repositories/run-rows";
import { RunStore } from "../repositories/run-store";
import { externalRun, linkedRunId } from "./run-links";
import { titleFrom } from "./run-title";

const CHECK_EVERY = Duration.minutes(1);

export interface RunImportsShape {
  readonly discover: (member: Member) => Effect.Effect<void>;
}

export class RunImports extends Context.Tag("@avazal/agents/RunImports")<
  RunImports,
  RunImportsShape
>() {}

export const RunImportsLive = Layer.effect(
  RunImports,
  Effect.gen(function* () {
    const db = yield* Database;
    const store = yield* RunStore;
    const connections = yield* Connections;
    const checked = yield* Ref.make(new Map<string, number>());

    const due = (member: Member) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) =>
        Ref.modify(checked, (last) => {
          const id = `${member.organizationId}:${member.userId}`;
          const at = last.get(id);
          return at !== undefined && now - at < Duration.toMillis(CHECK_EVERY)
            ? [false, last]
            : [true, new Map(last).set(id, now)];
        })
      );

    const archive = (row: RunRow) =>
      isFinal(stateOf(row))
        ? Effect.void
        : store.append(row, [
            { event: { _tag: "StateChanged", state: "done" }, key: "archived" },
          ]);

    const refresh = (row: RunRow, session: ExternalSession) =>
      row.updatedAt < session.activeAt
        ? store
            .touch(
              row.organizationId,
              row.harness,
              session.id,
              session.activeAt
            )
            .pipe(Effect.zipRight(store.wake(row.id)))
        : Effect.void;

    const adopt = (
      member: Member,
      key: Resolved,
      harness: HarnessId,
      session: ExternalSession
    ) =>
      Effect.gen(function* () {
        const linked = yield* store.linked(
          member.organizationId,
          harness,
          session.id
        );
        if (linked.length > 0) {
          return yield* Effect.forEach(
            linked,
            (row) => (session.archived ? archive(row) : refresh(row, session)),
            { discard: true }
          );
        }
        if (session.archived) {
          return;
        }
        const id = linkedRunId(member.organizationId, harness, session.id);
        const created = yield* store.create(
          externalRun(
            member,
            {
              harness,
              title: titleFrom(session.title),
              source: { _tag: "Direct" },
              target:
                key.connection.targets.find(
                  ({ id }) => id === session.targetId
                ) ?? null,
            },
            {
              id,
              connectionId: key.connection.id,
              access: "key",
              externalId: session.id,
              externalUrl: session.url,
            }
          )
        );
        yield* Effect.when(store.wake(id), () => Option.isSome(created));
      });

    const importFrom = (
      member: Member,
      requester: Requester,
      harness: HarnessId
    ) =>
      Effect.gen(function* () {
        const opened = yield* connections.openAll(member, harness);
        const key = opened.find(({ client }) => client.recent !== undefined);
        if (key?.client.recent === undefined) {
          return;
        }
        const sessions = yield* key.client.recent(requester).pipe(
          Effect.tapError((error) =>
            Effect.logInfo(
              "the agent's recent sessions could not be listed"
            ).pipe(
              Effect.annotateLogs({
                connectionId: key.connection.id,
                reason: error.reason,
              })
            )
          ),
          Effect.orElseSucceed((): readonly ExternalSession[] => [])
        );
        yield* Effect.forEach(
          sessions,
          (session) => adopt(member, key, harness, session),
          { discard: true }
        );
      });

    const discover = (member: Member) =>
      Effect.gen(function* () {
        if (!(yield* due(member))) {
          return;
        }
        const requester = yield* requesterOf(db, member);
        const starting = new Set(
          (yield* store.list(member))
            .filter(({ state }) => state === "queued")
            .map(({ harness }) => harness)
        );
        const harnesses = new Set(
          (yield* connections.list(member))
            .map(({ harness }) => harness)
            .filter((harness) => !starting.has(harness))
        );
        yield* Effect.forEach(
          harnesses,
          (harness) => importFrom(member, requester, harness),
          { discard: true }
        );
      }).pipe(Effect.withSpan("RunImports.discover"));

    return RunImports.of({ discover });
  })
);
