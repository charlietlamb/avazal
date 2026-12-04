import type { LinkInput } from "../../../../src/links/link-input";
import { threadRootOf } from "../../../../src/links/structural";

const minute = 60_000;
const burstGap = 15 * minute;
const maxThreadAge = 14 * 24 * 60 * minute;
const debounce = 90_000;
const topicSwitch =
  /(?:^|[.!?]\s+)(?:different (?:issue|topic)|(?:on (?:a )?)?separate (?:issue|topic|note)|unrelated|switching topics)\b/iu;

export const textOf = (event: LinkInput) => event.text?.trim() || event.title;
export const timeOf = (event: LinkInput) => Date.parse(event.occurredAt);
export const isMessage = (event: LinkInput) =>
  event.subject.startsWith("slack:");

export const channelOf = (event: LinkInput) => {
  if (!isMessage(event)) {
    return;
  }
  const root = threadRootOf(event);
  const end = root.lastIndexOf("/");
  return end > 0 ? root.slice(0, end) : undefined;
};

const newestFirst = (a: LinkInput, b: LinkInput) =>
  timeOf(b) - timeOf(a) || a.subject.localeCompare(b.subject);

const burstOf = (
  first: LinkInput,
  earlier: readonly LinkInput[],
  participants: ReadonlySet<string | undefined>
) => {
  const burst: LinkInput[] = [];
  let cursor = timeOf(first);
  for (const event of earlier) {
    const at = timeOf(event);
    if (at >= cursor) {
      continue;
    }
    if (cursor - at > burstGap || topicSwitch.test(textOf(event))) {
      break;
    }
    if (event.actor && participants.has(event.actor)) {
      burst.push(event);
      cursor = at;
    }
    if (burst.length === 3) {
      break;
    }
  }
  return burst.reverse();
};

export const conversationOf = (
  focal: LinkInput,
  events: readonly LinkInput[]
) => {
  const channel = channelOf(focal);
  if (!channel || topicSwitch.test(textOf(focal))) {
    return { unit: [focal], extracts: [] };
  }

  const root = threadRootOf(focal);
  const earlier = events
    .filter(
      (event) =>
        timeOf(event) < timeOf(focal) &&
        timeOf(event) >= timeOf(focal) - maxThreadAge &&
        event.organizationId === focal.organizationId &&
        event.subject !== focal.subject &&
        channelOf(event) === channel
    )
    .sort(newestFirst);
  const thread = earlier.filter((event) => threadRootOf(event) === root);
  const boundary = thread.findIndex((event) => topicSwitch.test(textOf(event)));
  const segment = (
    boundary < 0 ? thread : thread.slice(0, boundary + 1)
  ).reverse();
  const first = segment[0] ?? focal;
  const participants = new Set(
    (segment.length ? segment : [focal]).map((event) => event.actor)
  );
  const burst =
    boundary < 0
      ? burstOf(
          first,
          earlier.filter((event) => threadRootOf(event) !== root),
          participants
        )
      : [];
  return {
    unit: [
      ...burst,
      ...(segment.length
        ? segment
            .filter((event) => timeOf(event) - timeOf(first) <= debounce)
            .slice(0, 4)
        : [focal]),
    ],
    extracts: [
      ...burst,
      ...(segment.length > 4 ? [first, ...segment.slice(-3)] : segment),
    ],
  };
};
