import type { ExternalRun } from "@avazal/harnesses/harness";
import { isRetryable } from "@avazal/harnesses/harness-error";
import type { HarnessId } from "@avazal/harnesses/schema/harness";
import { isFinal } from "@avazal/harnesses/schema/run-state";
import type { RunEvent } from "@avazal/schema/agents/runs/events";
import type { RunSource, RunView } from "@avazal/schema/agents/runs/run";
import { makeId } from "@avazal/schema/ids/make-id";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer, Option } from "effect";
import { Connections, type Resolved } from "../repositories/connections";
import { type RunRow, stateOf, viewOf } from "../repositories/run-rows";
import { RunStore } from "../repositories/run-store";
import type { NewRun } from "../repositories/run-store-shape";
import { hashedRunId } from "./run-ids";
import { titleFrom } from "./run-title";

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

export const linkedRunId = (
  organizationId: string,
  harness: HarnessId,
  externalId: string
) => hashedRunId(organizationId, harness, externalId);

export const externalRun = (
  holder: Session,
  spec: Pick<NewRun, "harness" | "title" | "source"> &
    Partial<Pick<NewRun, "target">>,
  fields: Pick<
    NewRun,
    "id" | "connectionId" | "access" | "externalId" | "externalUrl"
  >
): NewRun => ({
  ...spec,
  ...fields,
  organizationId: holder.organizationId,
  requesterUserId: holder.userId,
  target: spec.target ?? null,
  state: "queued",
  bound: false,
  cursor: null,
});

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
    const connections = yield* Connections;

    const visibleWith = (key: Resolved, sessionId: string) =>
      (key.client.find?.(sessionId) ?? Effect.succeedNone).pipe(
        Effect.map(Option.map((external) => ({ key, external }))),
        Effect.catchAll((error) =>
          Effect.logInfo("the agent session could not be checked").pipe(
            Effect.annotateLogs({
              connectionId: key.connection.id,
              reason: isRetryable(error) ? "unavailable" : error.reason,
            }),
            Effect.as(Option.none<{ key: Resolved; external: ExternalRun }>())
          )
        )
      );

    const firstVisible = (opened: readonly Resolved[], sessionId: string) =>
      Effect.reduce(
        opened,
        Option.none<{ key: Resolved; external: ExternalRun }>(),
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
      fields: Pick<
        NewRun,
        "id" | "connectionId" | "access" | "externalId" | "externalUrl"
      >
    ) =>
      externalRun(
        holder,
        {
          harness: link.harness,
          title: titleFrom(link.prompt),
          source: link.source,
        },
        fields
      );

    const adopt = Effect.fn("RunLinks.adopt")(function* (
      holder: Session,
      link: SlackLink
    ) {
      const opened = yield* connections.openAll(holder, link.harness);
      const visible = yield* firstVisible(opened, link.sessionId);
      if (Option.isNone(visible)) {
        return Option.none<RunView>();
      }
      const { key, external } = visible.value;
      const linked = yield* store.linked(
        holder.organizationId,
        link.harness,
        external.id
      );
      if (linked.length > 0) {
        return Option.none<RunView>();
      }
      const id = linkedRunId(holder.organizationId, link.harness, external.id);
      const created = yield* open(
        linkedRun(holder, link, {
          id,
          connectionId: key.connection.id,
          access: "key",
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
            connectionId: null,
            access: "mirror",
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
