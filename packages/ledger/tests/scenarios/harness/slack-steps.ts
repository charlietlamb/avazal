import { Effect } from "effect";
import type { Call } from "../../support/slack-fake";
import { fake } from "../../support/test-slack";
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

const send = (org: Org, event: object) => org.transport.slack(event);

const nextTs = (org: Org, when: When) => {
  org.tick.value += 1;
  return slackTsAt(org.start, when, org.tick.value);
};

export interface Say {
  readonly app?: string;
  readonly at: When;
  readonly in: Channel;
  readonly thread?: Pick<Posted, "ts">;
}

const post = (org: Org, user: string, text: string, where: Say) =>
  Effect.gen(function* () {
    const ts = nextTs(org, where.at);
    yield* send(
      org,
      userPost(where.in, ts, user, text, where.thread?.ts, where.app)
    );
    return {
      channel: channels[where.in].id,
      subject: subjectOf(where.in, ts),
      text,
      ts,
      user,
    } satisfies Posted;
  });

export const say = (org: Org, who: Who, text: string, where: Say) =>
  post(org, cast[who].slack, text, where);

const botUserInfo = (bot: string) => (call: Call) =>
  call.params.get("user") === bot
    ? {
        body: {
          ok: true,
          user: { id: bot, name: "zapier", is_bot: true, profile: {} },
        },
      }
    : { body: { ok: false, error: "user_not_found" } };

export const botUserSay = (org: Org, bot: string, text: string, where: Say) =>
  Effect.sync(() => fake.handlers.set("users.info", botUserInfo(bot))).pipe(
    Effect.zipRight(post(org, bot, text, where)),
    Effect.ensuring(Effect.sync(() => fake.handlers.delete("users.info")))
  );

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
