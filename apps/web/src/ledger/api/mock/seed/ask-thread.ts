import type { EventView } from "@/ledger/api/contract/event";
import { at } from "@/ledger/api/mock/clock";
import {
  buildEvent,
  type EventSpec,
  ticketRef,
} from "@/ledger/api/mock/seed/event-builder";
import { dan, maya, priya } from "@/ledger/api/mock/seed/people";

const THREAD = {
  support: "slack:T01/C01SUPPORT/1733222880",
  eng: "slack:T01/C02ENG/1733158680",
  sales: "slack:T01/C03SALES/1733100000",
} as const;
const PR = "github:pr/avazal/avazal/1191";
const FIRST_SEQ = 9000;

export const slackMessage = (
  id: string,
  when: string,
  person: EventView["person"],
  channel: keyof typeof THREAD,
  text: string
): EventSpec => ({
  id: `evt_01ask${id}`,
  at: when,
  sourceId: "src_slack",
  type: "slack.message.posted",
  actor: `slack:user:T01:${person?.id ?? "Ines"}`,
  person,
  subject: THREAD[channel],
  title: `Message in #${channel}`,
  text,
  data: { channel },
});

const github = (
  id: string,
  when: string,
  type: string,
  data: EventView["data"]
): EventSpec => ({
  id: `evt_01ask${id}`,
  at: when,
  sourceId: "src_github",
  type,
  actor: "github:user:danokafor",
  person: dan,
  subject: PR,
  title: "Dedupe refund webhook retries",
  url: "https://github.com/avazal/avazal/pull/1191",
  refs: [ticketRef("ENG-412", "fixes")],
  data: { repo: "avazal/avazal", number: 1191, ...data },
});

const linear = (
  id: string,
  when: string,
  type: string,
  state?: string
): EventSpec => ({
  id: `evt_01ask${id}`,
  at: when,
  sourceId: "src_linear",
  type,
  actor: "linear:user:dan",
  person: dan,
  subject: "linear:ENG-412",
  title: "Retry failed webhooks once",
  refs: [ticketRef("ENG-412")],
  data: {
    key: "ENG-412",
    ...(state === undefined ? {} : { state, stateType: "started" }),
  },
});

const ACME_THREAD: readonly EventSpec[] = [
  linear("created412", at(3, "16:40"), "linear.issue.created"),
  slackMessage(
    "daneng",
    at(3, "16:58"),
    dan,
    "eng",
    "webhook retries are firing twice on refunds, picking it up"
  ),
  slackMessage("reply1", at(3, "17:04"), maya, "eng", "Acme flagged it too"),
  slackMessage(
    "reply2",
    at(3, "17:10"),
    priya,
    "eng",
    "the retry budget is per org"
  ),
  slackMessage(
    "reply3",
    at(3, "17:16"),
    dan,
    "eng",
    "will dedupe on the event id"
  ),
  linear("moved412", at(3, "17:20"), "linear.issue.moved", "In progress"),
  github("commit1", at(3, "17:42"), "github.commit.pushed", {}),
  github("commit2", at(3, "17:58"), "github.commit.pushed", {}),
  github("opened1191", at(0, "09:12"), "github.pull_request.opened", {}),
  github("checks1191", at(0, "09:30"), "github.check_suite.completed", {
    conclusion: "failure",
  }),
  slackMessage(
    "mayasupport",
    at(0, "10:46"),
    maya,
    "support",
    "Acme say refunds fired twice again this morning. They’re on a call with us at 2."
  ),
  slackMessage(
    "mayaasks",
    at(0, "10:51"),
    maya,
    "support",
    "@Charlie can you check the Acme webhook retries before their call?"
  ),
];

export const seedAcmeThread = (): EventView[] =>
  ACME_THREAD.map((spec, index) => buildEvent(spec, FIRST_SEQ + index));
