import { chainEventWriter } from "../../../fixtures/fixture-event";

const HOUR = 3_600_000;

export const regressionEvents = (
  number: number,
  area: string,
  clock: number
) => {
  const prefix = `regression-${number}`;
  const repo = `github:${prefix}/${area}`;
  const author = `github:user:${number}`;
  const slackActor = `slack:user:${number}`;
  const writer = chainEventWriter(number, prefix, clock, HOUR);
  const sha = (suffix: number) =>
    (number * 10 + suffix).toString(16).padStart(40, "0");
  const pull = (
    suffix: number,
    title: string,
    end: number,
    lifecycle: "merged" | "closed" = "merged",
    opened = suffix - 12,
    text?: string
  ) => {
    const base = {
      subject: `${repo}/pull/${number * 10 + suffix}`,
      title,
      actor: author,
    };
    return [
      writer("github", `pull-${suffix}-open`, opened, {
        ...base,
        type: "github.pull_request.opened",
        ...(text ? { text } : {}),
      }),
      writer("github", `pull-${suffix}-${lifecycle}`, end, {
        ...base,
        type: `github.pull_request.${lifecycle}`,
        data: {
          state: lifecycle,
          ...(lifecycle === "merged" ? { mergeCommitSha: sha(suffix) } : {}),
        },
      }),
    ] as const;
  };
  const ticket = (suffix: number, title: string) =>
    writer("generic", `ticket-${suffix}`, suffix - 18, {
      subject: `linear:${area.toUpperCase()}-${number * 10 + suffix}`,
      type: "linear.issue.created",
      actor: author,
      title,
    });
  const slack = (
    kind: "discussion" | "negative",
    offset: number,
    text: string,
    threadTs?: string
  ) => {
    const ts = `${(clock + offset * HOUR) / 1000}.000000`;
    return writer("slack", `${kind}-${offset}`, offset, {
      subject: `slack:T${number}/C${number}/${ts}`,
      type: threadTs ? "slack.message.replied" : "slack.message.posted",
      actor: slackActor,
      title: threadTs ? "Thread reply" : "Slack message",
      text,
      data: { ts, ...(threadTs ? { threadTs } : {}) },
    });
  };
  const deploy = (
    text: string,
    shipped: number,
    title = "Production deployment"
  ) =>
    writer("github", "deploy", 0, {
      subject: `${repo}/deployments/${number}`,
      type: "github.deployment.succeeded",
      title,
      text,
      data: { environment: "production", sha: sha(shipped) },
    });
  return { author, deploy, pull, slack, slackActor, ticket };
};
