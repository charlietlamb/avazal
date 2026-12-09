import { statedName } from "./stated-name";

export interface SubjectFacts {
  readonly author?: string;
  readonly channel?: string;
  readonly title?: string;
}

type Rule = readonly [
  RegExp,
  (match: RegExpExecArray, facts: SubjectFacts) => string,
];

const SLACK_CHANNEL = /^slack:channel:/;
const SLACK_MESSAGE = /^slack:([^:]+):\d+\.\d+$/;
const SLACK_DEPLOY = /^slack-deploy:/;
const FACTS_NEEDED = /^(?:slack|slack-deploy|gmail):/;
const WHITESPACE = /\s+/;
const SHORT_SHA = 7;

const firstName = (name: string) => name.trim().split(WHITESPACE)[0] ?? name;

const threadLabel = ({ author, channel }: SubjectFacts) => {
  if (author !== undefined) {
    return `${firstName(author)}'s ${channel === undefined ? "Slack thread" : `thread in #${channel}`}`;
  }
  return channel === undefined ? "Slack thread" : `Thread in #${channel}`;
};

const RULES: readonly Rule[] = [
  [
    /^github:(?:pr\/)?[^/]+\/([^/]+)\/(?:pull|issues)\/(\d+)$/,
    ([, repo, number]) => `${repo}#${number}`,
  ],
  [
    /^github:[^/]+\/([^/]+)\/commit\/([0-9a-f]+)$/,
    ([, repo, sha = ""]) => `${repo}@${sha.slice(0, SHORT_SHA)}`,
  ],
  [/^github:[^/]+\/([^/]+)\/deployments\/\d+$/, ([, repo]) => `${repo} deploy`],
  [
    /^github:[^/]+\/([^/]+)\/check_(?:suite|run)\/\d+$/,
    ([, repo]) => `${repo} checks`,
  ],
  [/^linear:(.+)$/, ([, key = ""]) => key],
  [/^linear-cycle:([^/]+)\/(\d+)$/, ([, team, n]) => `${team} cycle ${n}`],
  [/^linear-cycle:/, () => "Linear cycle"],
  [/^linear-project:/, () => "Linear project"],
  [
    SLACK_CHANNEL,
    (_, { channel }) =>
      channel === undefined ? "Slack channel" : `#${channel}`,
  ],
  [SLACK_MESSAGE, (_, facts) => threadLabel(facts)],
  [
    SLACK_DEPLOY,
    (_, { channel }) =>
      channel === undefined ? "Production deploy" : `Deploy in #${channel}`,
  ],
  [/^gmail:/, (_, { title }) => title ?? "Email thread"],
];

export const subjectLabel = (subject: string, facts: SubjectFacts = {}) => {
  for (const [pattern, label] of RULES) {
    const match = pattern.exec(subject);
    if (match) {
      return label(match, facts);
    }
  }
  return subject.split(":").at(-1) || subject;
};

export const needsFacts = (subject: string) => FACTS_NEEDED.test(subject);

const slackChannelOf = (subject: string) => SLACK_MESSAGE.exec(subject)?.[1];

const textOf = (value: unknown) =>
  typeof value === "string" && value !== "" ? value : undefined;

export const factsOf = (data: unknown, title?: string): SubjectFacts => {
  const author = statedName(data);
  const channel = textOf(
    (data as Record<string, unknown> | undefined)?.channelName
  );
  return {
    ...(author === undefined ? {} : { author }),
    ...(channel === undefined ? {} : { channel }),
    ...(title === undefined ? {} : { title }),
  };
};

interface LabelledEvent {
  readonly data?: unknown;
  readonly id: string;
  readonly subject: string;
}

interface LinkEnds {
  readonly from: string;
  readonly to: string;
}

export const refTarget = (event: LabelledEvent, ref: LinkEnds) =>
  ref.from === event.id || ref.from === event.subject ? ref.to : ref.from;

const sameChannelFacts = (event: LabelledEvent, target: string) => {
  const channel = slackChannelOf(target);
  const own = factsOf(event.data).channel;
  return channel !== undefined &&
    own !== undefined &&
    slackChannelOf(event.subject) === channel
    ? { channel: own }
    : {};
};

export const refLabel = (
  event: LabelledEvent,
  ref: LinkEnds,
  roots: ReadonlyMap<string, SubjectFacts> = new Map()
) => {
  const target = refTarget(event, ref);
  return subjectLabel(target, {
    ...sameChannelFacts(event, target),
    ...roots.get(target),
  });
};
