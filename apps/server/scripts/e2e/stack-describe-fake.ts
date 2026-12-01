export const DESCRIBE_TOOL = "trigger_describe";

interface Content {
  readonly text?: string;
}

interface Turn {
  readonly content: string | readonly Content[];
}

export interface DescribeRequest {
  readonly messages?: readonly Turn[];
}

interface Spoken {
  readonly references?: readonly { kind: string; label: string }[];
  readonly request?: string;
}

const FAKE_AGENT = "Scripted";
const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday"];
const EVERY_MESSAGE = /everything|any new message|every message|anyone posts/i;
const WEEKDAYS_AT_FIVE = /every weekday at 5 ?pm/i;
const MESSAGE_ME = /message me|dm me|tell me|send me/i;
const THREAD_REPLY = /reply in the thread/i;
const POST_TO = /post [^#]*to #([\w-]+)/i;
const EMAIL_SOMEONE = /email (?:the )?\w+/i;

const spokenOf = (request: DescribeRequest): Spoken => {
  const content = request.messages?.at(-1)?.content ?? "";
  const text =
    typeof content === "string"
      ? content
      : content.map((part) => part.text ?? "").join("");
  try {
    return JSON.parse(text) as Spoken;
  } catch {
    return {};
  }
};

const routesOf = (words: string) => {
  const posted = words.match(POST_TO)?.[1];
  return [
    ...(MESSAGE_ME.test(words) ? [{ _tag: "Me" }] : []),
    ...(THREAD_REPLY.test(words) ? [{ _tag: "Thread", mode: "draft" }] : []),
    ...(posted === undefined
      ? []
      : [{ _tag: "Channel", channel: posted, mode: "post" }]),
  ];
};

export const describeAnswer = (request: DescribeRequest) => {
  const { references = [], request: words = "" } = spokenOf(request);
  const posted = words.match(POST_TO)?.[1];
  const places = references
    .filter(({ kind, label }) => kind === "channel" && label !== posted)
    .map(({ label }) => label);
  const unsupported = words.match(EMAIL_SOMEONE)?.[0];
  const named = places.length === 0 ? {} : { where: places };
  const agent =
    references.find(({ kind }) => kind === "agent")?.label ?? FAKE_AGENT;
  return {
    answer: {
      agent,
      when: WEEKDAYS_AT_FIVE.test(words)
        ? {
            kind: "schedule",
            days: DAYS,
            at: "17:00",
            ...(places.length === 0 ? {} : { reads: places }),
          }
        : { kind: "message", ...named, every: EVERY_MESSAGE.test(words) },
      routes: routesOf(words),
      ...(unsupported === undefined ? {} : { unsupported: [unsupported] }),
    },
  };
};
