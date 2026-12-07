import type { EventView } from "@/ledger/api/contract/event";
import { workStateOf } from "@/ledger/components/state-icon/work-state";
import { channelOf } from "@/ledger/features/log/event-channel";
import { eventPerson } from "@/ledger/features/log/event-person";
import { deployVerb } from "@/ledger/features/timeline/deploy-outcome";
import { GITHUB_PHRASES } from "@/ledger/features/timeline/github-phrases";
import {
  ink,
  muted,
  onto,
  type Phrase,
  type PhraseSegment,
  prefixed,
} from "@/ledger/features/timeline/phrase-segment";

const channel = (event: EventView) => ink(prefixed("# ", channelOf(event)));

const slackVerb = (event: EventView) => {
  if (event.data?.parent !== undefined) {
    return "replied in";
  }
  return event.text?.includes("?") ? "asked about it in" : "posted in";
};

const assigned: Phrase = (event) => {
  const assignee = event.data?.assignee;
  if (assignee === undefined) {
    return [muted("unassigned it")];
  }
  return assignee === eventPerson(event)?.name
    ? [muted("took it")]
    : [muted("assigned it to"), ink(assignee)];
};

const inChannel =
  (verb: string): Phrase =>
  (event) => [muted(verb), channel(event)];

const named =
  (verb: string): Phrase =>
  (event) => [muted(verb), ink(event.title)];

const deployed =
  (verb: string): Phrase =>
  (event) => [
    muted(verb),
    ink(event.data?.project),
    ...onto("to", event.data?.target, ink),
  ];

const PHRASES: Readonly<Record<string, Phrase>> = {
  ...GITHUB_PHRASES,
  "linear.issue.created": () => [muted("created the ticket")],
  "linear.issue.moved": (event) => [
    muted("moved it to"),
    { ...ink(event.data?.state), state: workStateOf(event) },
  ],
  "linear.issue.assigned": assigned,
  "linear.comment.created": () => [muted("commented on the ticket")],
  "linear.project.created": named("created the project"),
  "linear.project.status_changed": (event) => [
    ...named("moved the project")(event, []),
    ...onto("to", event.data?.status, ink),
  ],
  "linear.cycle.created": named("created"),
  "linear.cycle.completed": named("completed"),
  "capy.session.started": () => [muted("picked it up in a session")],
  "capy.session.finished": () => [muted("finished the session")],
  "gmail.message.received": named("emailed about"),
  "gmail.message.sent": named("replied about"),
  "slack.message.posted": (event) => inChannel(slackVerb(event))(event, []),
  "slack.message.edited": inChannel("edited a message in"),
  "slack.message.deleted": () => [muted("deleted a message")],
  "slack.channel.renamed": inChannel("renamed the channel to"),
  "slack.channel.archived": inChannel("archived"),
  "slack.channel.unarchived": inChannel("unarchived"),
  "vercel.deployment.succeeded": deployed("deployed"),
  "vercel.deployment.failed": deployed("failed to deploy"),
  "slack.deployment": (event) => [
    muted(deployVerb(event)),
    { ...ink("production"), state: workStateOf(event) },
  ],
};

const phraseOf = (type: string) =>
  PHRASES[type] ?? PHRASES[type.slice(0, type.lastIndexOf("."))];

export const eventPhrase = (
  event: EventView,
  events: readonly EventView[] = []
): PhraseSegment[] =>
  (phraseOf(event.type)?.(event, events) ?? [muted(event.title)]).filter(
    (segment) => segment.text !== ""
  );
