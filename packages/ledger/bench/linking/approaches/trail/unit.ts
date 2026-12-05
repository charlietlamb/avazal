import type { LinkInput } from "../../../../src/links/link-input";
import { threadRootOf } from "../../../../src/links/structural";
import type { AsOfView } from "../../arena/contract";

const DAY = 86_400_000;
const CHANNEL_LINES = 3;
const THREAD_LINES = 8;

export interface Unit {
  readonly channelRoots: readonly string[];
  readonly context: readonly string[];
  readonly focal: string;
  readonly reply: boolean;
  readonly root: string;
}

const channelOf = (subject: string) =>
  subject.slice(0, subject.lastIndexOf("/"));
const textOf = (input: LinkInput, titled: boolean) =>
  !titled || input.subject.startsWith("slack:")
    ? (input.text ?? input.title ?? "").trim()
    : [input.title, input.text]
        .filter((part): part is string => Boolean(part?.trim()))
        .join("\n")
        .trim();
const lineOf = (input: LinkInput, focalAt: number, titled: boolean) =>
  `[${Math.round((focalAt - Date.parse(input.occurredAt)) / 60_000)} min earlier, ${input.actor ?? "unknown"}] ${textOf(input, titled)}`;

export const unitOf = (
  focal: LinkInput,
  view: AsOfView,
  channelDays: number,
  titled = false
): Unit => {
  const root = threadRootOf(focal);
  const at = Date.parse(focal.occurredAt);
  const earlier = view.events.filter(
    (input) => input.id !== focal.id && Date.parse(input.occurredAt) <= at
  );
  const thread = earlier
    .filter(
      (input) =>
        input.subject.startsWith("slack:") && threadRootOf(input) === root
    )
    .slice(-THREAD_LINES);
  const channel = focal.subject.startsWith("slack:")
    ? earlier
        .filter(
          (input) =>
            input.subject.startsWith("slack:") &&
            threadRootOf(input) === input.subject &&
            input.subject !== root &&
            channelOf(input.subject) === channelOf(focal.subject) &&
            at - Date.parse(input.occurredAt) <= channelDays * DAY
        )
        .slice(-CHANNEL_LINES)
    : [];
  return {
    root,
    reply: root !== focal.subject,
    focal: textOf(focal, titled),
    channelRoots: channel.map(({ subject }) => subject),
    context: [...channel, ...thread].map((input) => lineOf(input, at, titled)),
  };
};
