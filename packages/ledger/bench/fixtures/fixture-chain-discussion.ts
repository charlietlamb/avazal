import { type ChainEventWriter, ref } from "./fixture-event";
import { personName, slackActor, slackTeam } from "./fixture-people";
import { type FixtureTopic, fixtureTicket, MINUTE } from "./fixture-topics";

interface DiscussionCase {
  readonly deployAt: number;
  readonly org: number;
  readonly prSubject: string;
  readonly prUrl: string;
  readonly topic: FixtureTopic;
  readonly variant: number;
  readonly write: ChainEventWriter;
}

export const makeDiscussion = ({
  write,
  org,
  variant,
  deployAt,
  prSubject,
  prUrl,
  topic,
}: DiscussionCase) => {
  const rootTime = Math.floor((deployAt - 87 * MINUTE) / 1000);
  const threadSubject = `slack:${slackTeam(org)}/CENG/${rootTime}.004200`;
  const thread = write(
    "slack",
    "thread",
    -87,
    {
      type: "slack.message.posted",
      subject: threadSubject,
      actor: slackActor(org, 0),
      title: `#engineering · ${topic.component} review`,
      text: `I put a regression test in ${prUrl}. Can someone check the staged rollout before lunch?`,
      data: { channel: "engineering", displayName: personName(0) },
    },
    [ref(prSubject, "discusses")]
  );
  const reply = write(
    "slack",
    "reply",
    -52,
    {
      type: "slack.message.replied",
      subject: `${threadSubject}/reply/1`,
      actor: slackActor(org, 2),
      title: "Staging rollout looks good",
      text: "Replayed the fixture in staging. The old trace fails on main and passes on the branch.",
    },
    [ref(threadSubject, "reply_to")]
  );
  const decoyTicketKey = fixtureTicket(org, 9500 + variant);
  const decoyTicket = write("generic", "decoy-ticket", -68, {
    type: "linear.issue.created",
    subject: `linear:${decoyTicketKey}`,
    title: `${decoyTicketKey}: stale incident paging schedule`,
    text: "The old paging rotation was never retired. This incident predates the current deploy and belongs to another team.",
    data: { identifier: decoyTicketKey, priority: "P0", status: "triage" },
  });
  const decoy = write(
    "slack",
    "decoy",
    -24,
    {
      type: "slack.message.posted",
      subject: `${threadSubject}/unrelated`,
      actor: slackActor(org, 999),
      title: "#ops · wrong incident link",
      text: `Was ${decoyTicketKey} fixed by ${prUrl}? Ignore me if that's a separate rollout.`,
      data: { displayName: personName(0) },
    },
    [
      ref(prSubject, "discusses", org % 11 === 10 ? "asserted" : "derived"),
      ref(decoyTicket.input.subject, "mentions", "derived"),
    ]
  );
  return { discussion: [thread, reply], decoys: [decoyTicket, decoy] };
};
