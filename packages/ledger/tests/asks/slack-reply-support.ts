import { Clock, Effect } from "effect";
import { AskId, EventId } from "../../src/schema/ids";
import type { MessageCore } from "../../src/sources/slack/events/slack-events";
import { SlackLifecycle } from "../../src/sources/slack/lifecycle/slack-lifecycle";
import { editOf } from "../../src/sources/slack/mapping/edit-mapping";
import { postOf } from "../../src/sources/slack/mapping/message-mapping";
import { append, createdIds, seedSource } from "../support/test-store";
import { asksOf } from "./ask-support";
import { answerWith, judgeAll } from "./judge-support";

const SOURCE = "src_slack";
const channelOf = (id: string) => ({
  id,
  name: "support",
  topic: "",
  teamId: "T1",
});

export const timestamp = (at: number, offset: number) =>
  `${Math.floor(at / 1000) + offset}.000001`;

export const ACK = "Sure, will do";
const QUESTION = "can you acknowledge the handoff checklist?";

const record = (
  org: string,
  mapped: ReturnType<typeof postOf> | NonNullable<ReturnType<typeof editOf>>,
  sourceId: string
) =>
  Effect.gen(function* () {
    yield* seedSource(org, sourceId, "slack");
    const { target, refTier, eventKey, event } = mapped;
    const written = yield* append(org, {
      sourceId,
      mode: "live",
      items: [
        {
          target,
          refTier,
          basis: "slack",
          logicalId: `${sourceId}:${eventKey}`,
          event,
        },
      ],
    });
    const [id] = createdIds(written);
    if (id === undefined) {
      return yield* Effect.dieMessage("Expected a new Slack event");
    }
    return { id: EventId.make(id), subject: event.subject };
  });

export const slackPost = (
  org: string,
  message: MessageCore,
  { channel = "C1", sourceId = SOURCE } = {}
) => record(org, postOf(channelOf(channel), message), sourceId);

export const slackEdit = (
  org: string,
  original: MessageCore,
  text: string,
  ts: string
) => {
  const edited = editOf(
    channelOf("C1"),
    { ...original, text, edited: { ts, user: original.user } },
    original
  );
  return edited === undefined
    ? Effect.dieMessage("Expected a changed Slack message")
    : record(org, edited, SOURCE);
};

export const deleteSlackPost = (org: string, message: MessageCore) =>
  Effect.gen(function* () {
    const slack = yield* SlackLifecycle;
    const at = yield* Clock.currentTimeMillis;
    yield* slack.deleteMessage(
      { orgId: org, sourceId: SOURCE },
      {
        author: message.user,
        channel: "C1",
        channelName: "support",
        teamId: "T1",
        ts: message.ts,
      },
      Math.floor(at / 1000)
    );
  }).pipe(Effect.orDie);

export const askInSlack = (
  org: string,
  user: string,
  ts: string,
  channel = "C1"
) =>
  Effect.gen(function* () {
    answerWith({ asksAction: 0.95, requestsWork: 0.1 });
    const post = yield* slackPost(
      org,
      { user: "UMAYA", text: `<@${user}> ${QUESTION}`, ts },
      { channel }
    );
    yield* judgeAll(org);
    const ask = (yield* asksOf(org)).find(
      ({ last_event_id }) => last_event_id === post.id
    );
    if (ask === undefined) {
      return yield* Effect.dieMessage("Expected an Inbox ask");
    }
    return { ...post, ask: AskId.make(ask.id) };
  });
