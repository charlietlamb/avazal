import { at } from "@/ledger/api/mock/clock";
import type { EventSpec } from "@/ledger/api/mock/seed/event-builder";
import { maya, priya } from "@/ledger/api/mock/seed/people";

const CHANNEL = "C07TEAM";
const ROOT = `slack:${CHANNEL}:1796654964.191789`;
const team = { channel: CHANNEL, channelName: "team" };

const reply = (
  id: EventSpec["id"],
  time: string,
  ts: string,
  author: { readonly person: EventSpec["person"]; readonly user: string },
  text: string
): EventSpec => ({
  id,
  at: at(0, time),
  sourceId: "src_slack",
  type: "slack.message.posted",
  actor: `slack:user:T01:${author.user}`,
  person: author.person,
  subject: `slack:${CHANNEL}:${ts}`,
  title: "Message in #team",
  text,
  refs: [{ to: ROOT, rel: "replies_to" }],
  data: team,
});

export const SLACK_THREAD: readonly EventSpec[] = [
  {
    id: "evt_01log1102slackayushteam",
    at: at(0, "11:02"),
    sourceId: "src_slack",
    type: "slack.message.posted",
    actor: "slack:user:T01:U07AYUSH",
    subject: ROOT,
    title: "Message in #team",
    text: "usage events are double counting on the annual plan, anyone seen this?",
    data: { ...team, actorName: "Ayush Rodrigues" },
  },
  reply(
    "evt_01log1105slackmayateam",
    "11:05",
    "1796655120.004100",
    { person: maya, user: "U04" },
    "yes, the reset job runs twice after a plan change"
  ),
  reply(
    "evt_01log1108slackpriyateam",
    "11:08",
    "1796655300.008200",
    { person: priya, user: "U02" },
    "<@U07AYUSH|Ayush> <@U04|Maya> fix is up in <https://github.com/avazal/avazal/pull/1190|#1190>, it skips the reset when `plan_changed_at` is already set"
  ),
];
