import { createHash } from "node:crypto";
import { isFinal, type RunEvent } from "@avazal/schema/agents/runs/events";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { RunSource, RunView } from "@avazal/schema/agents/runs/run";
import { makeId } from "@avazal/schema/ids/make-id";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer, Option, Schema } from "effect";
import type { ExternalRun } from "../harness/harness";
import { isRetryable } from "../harness/harness-error";
import { HarnessKeys, type OpenedKey } from "../repositories/harness-keys";
import { type RunRow, stateOf, viewOf } from "../repositories/run-rows";
import { type NewRun, RunStore } from "../repositories/run-store";
import { titleFrom } from "./run-control";

export interface SlackLink {
  readonly by: string;
  readonly harness: HarnessId;
  readonly prompt: string;
  readonly sessionId: string;
  readonly source: RunSource;
  readonly url: string;
}

export interface AgentSaid {
  readonly at: Date;
  readonly messageId: string;
  readonly text: string;
}

export interface ThreadAgent {
  readonly conversationId: string;
  readonly memberId: string;
  readonly organizationId: string;
  readonly threadRootId: string;
}

export interface RunLinksShape {
  readonly adopt: (
    holder: Session,
    link: SlackLink
  ) => Effect.Effect<Option.Option<RunView>>;
  readonly heard: (
    agent: ThreadAgent,
    said: AgentSaid
  ) => Effect.Effect<boolean>;
  readonly mirror: (
    holder: Session,
    agent: ThreadAgent,
    link: SlackLink,
    said: AgentSaid
  ) => Effect.Effect<Option.Option<RunView>>;
}

export class RunLinks extends Context.Tag("@avazal/agents/RunLinks")<
  RunLinks,
  RunLinksShape
>() {}

const RUN_ID_LENGTH = 24;
const decodeRunId = Schema.decodeSync(AgentRunId);

const hashedRunId = (...parts: readonly string[]) =>
  decodeRunId(
    `arun_${createHash("sha256")
      .update(parts.join(":"))
      .digest("hex")
      .slice(0, RUN_ID_LENGTH)}`
  );

export const linkedRunId = (
  organizationId: string,
  harness: HarnessId,
  externalId: string
) => hashedRunId(organizationId, harness, externalId);

export const threadRunId = (agent: ThreadAgent) =>
  hashedRunId(
    agent.organizationId,
    "thread",
    agent.conversationId,
    agent.threadRootId,
    agent.memberId
  );

const saidEvents = (said: AgentSaid) => {
  const version = `${said.messageId}:${said.at.getTime()}`;
  const review: RunEvent = { _tag: "StateChanged", state: "review" };
  return [
    ...(said.text === ""
      ? []
      : [
          {
            event: {
              _tag: "TextDone",
              partId: said.messageId,
              text: said.text,
            } satisfies RunEvent,
            key: `slack:${version}`,
          },
        ]),
    { event: review, key: `review:${version}` },
  ];
};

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

    const open = (run: NewRun, link: SlackLink) =>
      Effect.gen(function* () {
        const created = yield* store.create(run);
        if (Option.isNone(created)) {
          return Option.none<RunRow>();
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
        return Option.some(created.value);
      });

    const linkedRun = (
      holder: Session,
      link: SlackLink,
      fields: Pick<NewRun, "id" | "credentialId" | "externalId" | "externalUrl">
    ): NewRun => ({
      ...fields,
      organizationId: holder.organizationId,
      requesterUserId: holder.userId,
      harness: link.harness,
      title: titleFrom(link.prompt),
      target: null,
      state: "queued",
      source: link.source,
      bound: false,
      cursor: null,
    });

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
      const created = yield* open(
        linkedRun(holder, link, {
          id,
          credentialId: key.view.id,
          externalId: external.id,
          externalUrl: external.url ?? link.url,
        }),
        link
      );
      yield* Effect.when(store.wake(id), () => Option.isSome(created));
      return Option.map(created, viewOf);
    });

    const heard = Effect.fn("RunLinks.heard")(function* (
      agent: ThreadAgent,
      said: AgentSaid
    ) {
      const row = yield* store.row(threadRunId(agent));
      if (
        Option.isNone(row) ||
        row.value.organizationId !== agent.organizationId
      ) {
        return false;
      }
      if (!isFinal(stateOf(row.value))) {
        yield* store.append(row.value, saidEvents(said));
      }
      return true;
    });

    const mirror = Effect.fn("RunLinks.mirror")(function* (
      holder: Session,
      agent: ThreadAgent,
      link: SlackLink,
      said: AgentSaid
    ) {
      const created = yield* open(
        {
          ...linkedRun(holder, link, {
            id: threadRunId(agent),
            credentialId: null,
            externalId: link.sessionId,
            externalUrl: link.url,
          }),
          state: "review",
        },
        link
      );
      if (Option.isNone(created)) {
        return Option.none<RunView>();
      }
      yield* store.append(created.value, saidEvents(said));
      return Option.some(viewOf(created.value));
    });

    return RunLinks.of({ adopt, heard, mirror });
  })
);
