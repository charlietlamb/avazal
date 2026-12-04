import { eventKey, FIXTURE_AS_OF, fixtureEvent, ref } from "./fixture-event";
import {
  githubActor,
  personName,
  slackActor,
  slackTeam,
} from "./fixture-people";
import { DAY, fixtureTicket, MINUTE, pick, topics } from "./fixture-topics";

export const chainVariants = ["agent-p0", "agent-p1", "human-p0"] as const;

export const makeChain = (org: number, variant: number) => {
  const scenario = pick(chainVariants, variant);
  const managed = scenario !== "human-p0";
  const priority = scenario === "agent-p1" ? "P1" : "P0";
  const tokenCostUsd = managed ? (86 + ((org + variant) % 61)) / 100 : null;
  const topic = pick(topics, org + variant * 2);
  const actor = githubActor(org, 0);
  const participant = slackActor(org, 0);
  const project = `studio-${org}/${topic.component}`;
  const repo = `https://github.com/${project}`;
  const prNumber = 41 + variant;
  const ticketKey = fixtureTicket(org, prNumber);
  const ticketSubject = `linear:${ticketKey}`;
  const prSubject = `github:${project}/pull/${prNumber}`;
  const sessionSubject = `agent:codex-${org}-${prNumber}`;
  const sha = (104_123 + org * 3 + variant).toString(16).padStart(40, "0");
  const commitSubject = `github:${project}/commit/${sha}`;
  const deploySubject = `github:${project}/deployments/${786 + variant}`;
  const deployAt =
    Date.parse(FIXTURE_AS_OF) -
    (org % 14) * DAY -
    (300 + variant * 150) * MINUTE;
  const rootTime = Math.floor((deployAt - 87 * MINUTE) / 1000);
  const threadSubject = `slack:${slackTeam(org)}/CENG/${rootTime}.004200`;
  const key = (kind: string) => `chain-${org}-${variant}-${kind}`;
  const at = (minutes: number) => deployAt + minutes * MINUTE;
  const ticket = fixtureEvent(org, "generic", key("ticket"), at(-360), {
    type: "linear.issue.created",
    subject: ticketSubject,
    title: `${ticketKey}: ${topic.issue}`,
    text: `On-call confirmed that ${topic.cue}. Acceptance: ${topic.fix}.`,
    data: { identifier: ticketKey, priority, status: "in_progress" },
  });
  const session = fixtureEvent(org, "agent", key("session"), at(-158), {
    type: "agent.session.completed",
    subject: sessionSubject,
    title: `Codex completed ${ticketKey}`,
    text: `Reproduced ${topic.issue}. Changed the worker to ${topic.fix}; added a regression spec and handed off for review.`,
    data: {
      model: "gpt-6.2",
      harness: "codex",
      inputTokens: 28_500 + org * 11,
      outputTokens: 8490 + variant * 79,
      tokenCostUsd,
    },
  });
  const pr = fixtureEvent(
    org,
    "github",
    key("pr"),
    at(-130),
    {
      type: "github.pull_request.opened",
      subject: prSubject,
      actor,
      title: `Fix ${topic.issue}`,
      text: `Fixes ${ticketKey}. This changes one path to ${topic.fix} and adds a regression test.`,
      url: `${repo}/pull/${prNumber}`,
    },
    [
      ref(ticketSubject, "fixes", "verified"),
      ...(managed ? [ref(sessionSubject, "from")] : []),
    ]
  );
  const commit = fixtureEvent(org, "github", key("commit"), at(-122), {
    type: "github.commit.pushed",
    subject: commitSubject,
    actor,
    title: `Add regression coverage for ${topic.component}`,
    text: `Assert that ${topic.cue} no longer causes a failure.`,
    data: { sha, branch: `fix/${topic.component}-${prNumber}` },
  });
  const thread = fixtureEvent(
    org,
    "slack",
    key("thread"),
    at(-87),
    {
      type: "slack.message.posted",
      subject: threadSubject,
      actor: participant,
      title: `#engineering · ${topic.component} review`,
      text: `I put a regression test in ${repo}/pull/${prNumber}. Can someone check the staged rollout before lunch?`,
      data: { channel: "engineering", displayName: personName(0) },
    },
    [ref(prSubject, "discusses")]
  );
  const reply = fixtureEvent(
    org,
    "slack",
    key("reply"),
    at(-52),
    {
      type: "slack.message.replied",
      subject: `${threadSubject}/reply/1`,
      actor: slackActor(org, 2),
      title: "Staging rollout looks good",
      text: "Replayed the fixture in staging. The old trace fails on main and passes on the branch.",
    },
    [ref(threadSubject, "reply_to")]
  );
  const check = fixtureEvent(
    org,
    "github",
    key("check"),
    at(-40),
    {
      type: "github.check_run.completed",
      subject: `github:${project}/checks/${381 + variant}`,
      actor: "github:bot:actions",
      title: "CI passed: unit tests and lint",
      text: "Passed 281 tests in 2m 17s. A flaky browser spec ran on the second attempt.",
      data: { conclusion: "success" },
    },
    [ref(prSubject, "checks"), ref(commitSubject, "checks")]
  );
  const review = fixtureEvent(
    org,
    "github",
    key("review"),
    at(-28),
    {
      type: "github.pull_request.reviewed",
      subject: `${prSubject}/reviews/1`,
      actor: githubActor(org, 2),
      title: "Approved after staging verification",
      text: "The migration is additive and the fallback stays on until we have two good deploys.",
      data: { state: "approved" },
    },
    [ref(prSubject, "reviews")]
  );
  const merge = fixtureEvent(
    org,
    "github",
    key("merge"),
    at(-16),
    {
      type: "github.pull_request.merged",
      subject: prSubject,
      actor,
      title: `Merged #${prNumber}: ${topic.issue}`,
      data: { sha, branch: "main" },
    },
    [ref(commitSubject, "contains", "verified")]
  );
  const deploy = fixtureEvent(
    org,
    "github",
    key("deploy"),
    at(0),
    {
      type: "github.deployment.succeeded",
      subject: deploySubject,
      actor: "github:bot:release",
      title: `Production deploy: ${topic.component}`,
      text: "Canary completed at 10% and 50%. Error rates stayed flat and the rollout reached 100%.",
      data: { environment: "production", sha },
    },
    [ref(commitSubject, "contains", "verified"), ref(prSubject, "contains")]
  );
  const decoyTicketKey = fixtureTicket(org, 9500 + variant);
  const decoyTicket = fixtureEvent(
    org,
    "generic",
    key("decoy-ticket"),
    at(-68),
    {
      type: "linear.issue.created",
      subject: `linear:${decoyTicketKey}`,
      title: `${decoyTicketKey}: stale incident paging schedule`,
      text: "The old paging rotation was never retired. This incident predates the current deploy and belongs to another team.",
      data: { identifier: decoyTicketKey, priority: "P0", status: "triage" },
    }
  );
  const decoy = fixtureEvent(
    org,
    "slack",
    key("decoy"),
    at(-24),
    {
      type: "slack.message.posted",
      subject: `${threadSubject}/unrelated`,
      actor: slackActor(org, 999),
      title: "#ops · wrong incident link",
      text: `Was ${decoyTicketKey} fixed by ${repo}/pull/${prNumber}? Ignore me if that's a separate rollout.`,
      data: { displayName: personName(0) },
    },
    [
      ref(prSubject, "discusses", org % 11 === 10 ? "asserted" : "derived"),
      ref(decoyTicket.input.subject, "mentions", "derived"),
    ]
  );
  const related = [
    ticket,
    ...(managed ? [session] : []),
    pr,
    commit,
    thread,
    reply,
    check,
    merge,
    deploy,
    review,
  ];
  return {
    rows: [...related.slice(0, -3), decoyTicket, decoy, merge, deploy, review],
    deploy,
    truth: {
      orgId: deploy.orgId,
      deploySubject: deploy.input.subject,
      prSubject: pr.input.subject,
      events: related.map(eventKey),
      decoyEvents: [decoyTicket, decoy].map(eventKey),
      matchesP0Trigger: scenario === "agent-p0",
      scenario,
      tokenCostUsd,
    },
  };
};

export type FixtureChain = ReturnType<typeof makeChain>["truth"];
