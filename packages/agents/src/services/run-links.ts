import { createHash } from "node:crypto";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { RunSource, RunView } from "@avazal/schema/agents/runs/run";
import { makeId } from "@avazal/schema/ids/make-id";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer, Option, Schema } from "effect";
import type { ExternalRun } from "../harness/harness";
import { isRetryable } from "../harness/harness-error";
import { HarnessKeys, type OpenedKey } from "../repositories/harness-keys";
import { viewOf } from "../repositories/run-rows";
import { RunStore } from "../repositories/run-store";
import { titleFrom } from "./run-control";

export interface SlackLink {
  readonly by: string;
  readonly harness: HarnessId;
  readonly prompt: string;
  readonly sessionId: string;
  readonly source: RunSource;
}

export interface RunLinksShape {
  readonly adopt: (
    holder: Session,
    link: SlackLink
  ) => Effect.Effect<Option.Option<RunView>>;
}

export class RunLinks extends Context.Tag("@avazal/agents/RunLinks")<
  RunLinks,
  RunLinksShape
>() {}

const RUN_ID_LENGTH = 24;
const decodeRunId = Schema.decodeSync(AgentRunId);

export const linkedRunId = (
  organizationId: string,
  harness: HarnessId,
  externalId: string
) =>
  decodeRunId(
    `arun_${createHash("sha256")
      .update(`${organizationId}:${harness}:${externalId}`)
      .digest("hex")
      .slice(0, RUN_ID_LENGTH)}`
  );

export const RunLinksLive = Layer.effect(
  RunLinks,
  Effect.gen(function* () {
    const store = yield* RunStore;
    const keys = yield* HarnessKeys;

    const visibleWith = (key: OpenedKey, sessionId: string) =>
      key.client.find(sessionId).pipe(
        Effect.map(Option.map((external) => ({ key, external }))),
        Effect.catchAll((error) =>
          Effect.logInfo("the agent session could not be checked").pipe(
            Effect.annotateLogs({
              credentialId: key.view.id,
              reason: isRetryable(error) ? "unavailable" : error.reason,
            }),
            Effect.as(Option.none<{ key: OpenedKey; external: ExternalRun }>())
          )
        )
      );

    const firstVisible = (opened: readonly OpenedKey[], sessionId: string) =>
      Effect.reduce(
        opened,
        Option.none<{ key: OpenedKey; external: ExternalRun }>(),
        (found, key) =>
          Option.isSome(found)
            ? Effect.succeed(found)
            : visibleWith(key, sessionId)
      );

    const adopt = Effect.fn("RunLinks.adopt")(function* (
      holder: Session,
      link: SlackLink
    ) {
      const opened = yield* keys.openAll(holder, link.harness);
      const visible = yield* firstVisible(opened, link.sessionId);
      if (Option.isNone(visible)) {
        return Option.none<RunView>();
      }
      const { key, external } = visible.value;
      if (
        yield* store.linked(holder.organizationId, link.harness, external.id)
      ) {
        return Option.none<RunView>();
      }
      const id = linkedRunId(holder.organizationId, link.harness, external.id);
      const created = yield* store.create({
        id,
        organizationId: holder.organizationId,
        requesterUserId: holder.userId,
        credentialId: key.view.id,
        harness: link.harness,
        title: titleFrom(link.prompt),
        target: null,
        state: "queued",
        externalId: external.id,
        externalUrl: external.url,
        source: link.source,
        bound: false,
        cursor: null,
      });
      if (Option.isNone(created)) {
        return Option.none<RunView>();
      }
      yield* store.append(created.value, [
        {
          event: {
            _tag: "UserMessage",
            messageId: yield* makeId("arev"),
            text: link.prompt,
            by: link.by,
            via: "slack",
          },
          key: "prompt",
        },
      ]);
      yield* store.wake(id);
      return Option.some(viewOf(created.value));
    });

    return RunLinks.of({ adopt });
  })
);
