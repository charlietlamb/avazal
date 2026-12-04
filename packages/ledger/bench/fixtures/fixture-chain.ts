import { makeDiscussion } from "./fixture-chain-discussion";
import { makePaths } from "./fixture-chain-paths";
import {
  chainEventWriter,
  eventKey,
  FIXTURE_AS_OF,
  ref,
} from "./fixture-event";
import { githubActor } from "./fixture-people";
import { DAY, fixtureTicket, MINUTE, pick, topics } from "./fixture-topics";

export const chainVariants = ["agent-p0", "agent-p1", "human-p0"] as const;

export const makeChain = (org: number, variant: number) => {
  const scenario = pick(chainVariants, variant);
  const managed = scenario !== "human-p0";
  const priority = scenario === "agent-p1" ? "P1" : "P0";
  const tokenCostUsd = managed ? (86 + ((org + variant) % 61)) / 100 : null;
  const topic = pick(topics, org + variant * 2);
  const actor = githubActor(org, 0);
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
  const write = chainEventWriter(
    org,
    `chain-${org}-${variant}`,
    deployAt,
    MINUTE
  );
  const ticket = write("generic", "ticket", -360, {
    type: "linear.issue.created",
    subject: ticketSubject,
    title: `${ticketKey}: ${topic.issue}`,
    text: `On-call confirmed that ${topic.cue}. Acceptance: ${topic.fix}.`,
    data: { identifier: ticketKey, priority, status: "in_progress" },
  });
  const session = managed
    ? write(
        "agent",
        "session",
        -158,
        {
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
        },
        [ref(ticketSubject, "for")]
      )
    : undefined;
  const prUrl = `${repo}/pull/${prNumber}`;
  const { discussion, decoyTicket, decoy } = makeDiscussion({
    write,
    org,
    variant,
    deployAt,
    prSubject,
    prUrl,
    topic,
  });
  const decoys = [decoyTicket, decoy];
  const mention =
    scenario === "agent-p1"
      ? ` Unrelated: ${decoyTicket.input.subject.slice("linear:".length)}.`
      : "";
  const pr = write(
    "github",
    "pr",
    -130,
    {
      type: "github.pull_request.opened",
      subject: prSubject,
      actor,
      title: `Fix ${topic.issue}`,
      text: `Fixes ${ticketKey}. This changes one path to ${topic.fix} and adds a regression test.${mention}`,
      url: prUrl,
    },
    [
      ref(ticketSubject, "fixes", "verified"),
      ...(session ? [ref(session.input.subject, "from")] : []),
      ...(mention ? [ref(decoyTicket.input.subject, "fixes", "derived")] : []),
    ]
  );
  const commit = write("github", "commit", -122, {
    type: "github.commit.pushed",
    subject: commitSubject,
    actor,
    title: `Add regression coverage for ${topic.component}`,
    text: `Assert that ${topic.cue} no longer causes a failure.`,
    data: { sha, branch: `fix/${topic.component}-${prNumber}` },
  });
  const check = write(
    "github",
    "check",
    -40,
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
  const review = write(
    "github",
    "review",
    -28,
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
  const merge = write(
    "github",
    "merge",
    -16,
    {
      type: "github.pull_request.merged",
      subject: prSubject,
      actor,
      title: `Merged #${prNumber}: ${topic.issue}`,
      data: { sha, branch: "main" },
    },
    [ref(commitSubject, "contains", "verified")]
  );
  const deploy = write(
    "github",
    "deploy",
    0,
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
  const beforeDeploy = [
    ticket,
    ...(session ? [session] : []),
    pr,
    commit,
    ...discussion,
    check,
  ];
  const related = [...beforeDeploy, merge, deploy, review];
  return {
    rows: [...beforeDeploy, ...decoys, merge, deploy, review],
    deploy,
    truth: {
      orgId: deploy.orgId,
      deploySubject: deploy.input.subject,
      prSubject: pr.input.subject,
      events: related.map(eventKey),
      edges: related.flatMap((from) =>
        from.input.refs.flatMap(({ to, rel }, index) =>
          related
            .filter((target) => target !== from && target.input.subject === to)
            .map((target) => ({
              from: eventKey(from),
              to: eventKey(target),
              rel,
              basis: from.refBasis[index],
            }))
        )
      ),
      paths: makePaths({ deploy, pr, commit, session, ticket }),
      decoyEvents: decoys.map(eventKey),
      matchesP0Trigger: scenario === "agent-p0",
      scenario,
      tokenCostUsd,
    },
  };
};
