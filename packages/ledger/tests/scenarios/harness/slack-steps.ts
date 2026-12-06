import { Effect } from "effect";
import { nowMillis } from "../../support/test-intake";
import { deliver, drain } from "../../support/test-slack";
import { type Channel, cast, channels, type Who } from "../org/cast";
import {
  botPost,
  deleted,
  edited,
  type Posted,
  subjectOf,
  userPost,
} from "../org/slack-events";
import type { Org } from "./synthetic-org";
import { slackTsAt, type When } from "./timeline";

export const mention = (who: Who) => `<@${cast[who].slack}>`;

const send = (org: Org, event: object) =>
  Effect.flatMap(nowMillis, (now) =>
    deliver(org.workspace, event, { nowMillis: now })
  ).pipe(Effect.zipLeft(drain), Effect.orDie);

const nextTs = (org: Org, when: When) => {
  org.tick.value += 1;
  return slackTsAt(org.start, when, org.tick.value);
};

export interface Say {
  readonly at: When;
  readonly in: Channel;
  readonly thread?: Pick<Posted, "ts">;
}

export const say = (org: Org, who: Who, text: string, where: Say) =>
  Effect.gen(function* () {
    const ts = nextTs(org, where.at);
    const user = cast[who].slack;
    yield* send(org, userPost(where.in, ts, user, text, where.thread?.ts));
    return {
      channel: channels[where.in].id,
      subject: subjectOf(where.in, ts),
      text,
      ts,
      user,
    } satisfies Posted;
  });

export const botSay = (org: Org, text: string, where: Say) =>
  Effect.gen(function* () {
    const ts = nextTs(org, where.at);
    yield* send(
      org,
      botPost(where.in, ts, "B07DEPLOY", text, where.thread?.ts)
    );
    return subjectOf(where.in, ts);
  });

export const edit = (
  org: Org,
  posted: Posted,
  text: string,
  where: Pick<Say, "at" | "in">
) =>
  send(org, edited(where.in, posted, nextTs(org, where.at), posted.text, text));

export const erase = (
  org: Org,
  posted: Posted,
  where: Pick<Say, "at" | "in">
) => send(org, deleted(where.in, posted, nextTs(org, where.at)));
