import { slackConversationUrl } from "@avazal/search/text/slack";
import { hex } from "./kit";
import { forgeline, tallyrail } from "./orgs";
import { stories } from "./stories";
import { noises } from "./stories/noise";
import { shareds } from "./stories/shared";
import type { CorpusEvent, Draft, Gold, Org, Rooted } from "./types";

const ORGS: Record<string, Org> = { tallyrail, forgeline };

interface Placed {
  readonly draft: Draft;
  readonly gold: Gold;
  readonly id: string;
  readonly org: Org;
}

const orgOf = (id: string) => {
  const found = ORGS[id];
  if (!found) {
    throw new Error(`unknown org ${id}`);
  }
  return found;
};

const pad = (index: number) => String(index + 1).padStart(2, "0");

const placed: Placed[] = [
  ...stories.flatMap((item) =>
    item.drafts.map((draft, index) => ({
      id: `${item.id}/${pad(index)}`,
      org: orgOf(item.org),
      draft,
      gold: {
        story: item.id,
        touches: [],
        explicitness: draft.explicitness,
        family: item.family,
      },
    }))
  ),
  ...shareds.map((item) => ({
    id: item.id,
    org: orgOf(item.org),
    draft: item.draft,
    gold: {
      story: null,
      touches: item.touches,
      explicitness: item.draft.explicitness,
      family: "shared" as const,
    },
  })),
  ...noises.flatMap((item) =>
    item.drafts.map((draft, index) => ({
      id: `noise/${item.org}/${item.kind}/${pad(index)}`,
      org: orgOf(item.org),
      draft,
      gold: {
        story: null,
        touches: [],
        explicitness: draft.explicitness,
        family: "noise" as const,
      },
    }))
  ),
];

const storyIds = new Set(stories.map((item) => item.id));
for (const item of shareds) {
  for (const touched of item.touches) {
    if (!storyIds.has(touched)) {
      throw new Error(`${item.id} touches unknown story ${touched}`);
    }
  }
}

const seen = new Set<string>();
for (const item of placed) {
  if (seen.has(item.id)) {
    throw new Error(`duplicate event id ${item.id}`);
  }
  seen.add(item.id);
}

const tsOf = (item: Placed) => {
  const seconds = Math.floor(Date.parse(item.draft.at) / 1000);
  const micros = String(
    Number.parseInt(hex(item.id, 8), 16) % 1_000_000
  ).padStart(6, "0");
  return `${seconds}.${micros}`;
};

const stamps = new Map(placed.map((item) => [item.id, tsOf(item)]));

const roots = new Map<string, Rooted>();
for (const item of placed) {
  const key = item.draft.slack?.key;
  if (key === undefined) {
    continue;
  }
  const channelKey = item.draft.slack?.channel;
  const channel = item.org.channels.find(
    (candidate) => candidate.key === channelKey
  );
  if (!channel) {
    throw new Error(`thread key ${key} must be on a root message (${item.id})`);
  }
  if (roots.has(key)) {
    throw new Error(`duplicate thread key ${key}`);
  }
  const ts = stamps.get(item.id) ?? "";
  roots.set(key, {
    subject: `slack:${channel.id}:${ts}`,
    ts,
    channel,
    permalink: slackConversationUrl(item.org.slackDomain, channel.id, ts),
  });
}

const rootOf = (key: string) => {
  const found = roots.get(key);
  if (!found) {
    throw new Error(`unknown thread key ${key}`);
  }
  return found;
};

const built = placed.map((item) => {
  const ts = stamps.get(item.id) ?? "";
  const thread = item.draft.slack?.thread;
  if (
    thread !== undefined &&
    Date.parse(item.draft.at) < Number(rootOf(thread).ts) * 1000
  ) {
    throw new Error(`${item.id} replies before its root ${thread}`);
  }
  const event = item.draft.build({
    ts,
    root: rootOf,
    text: (raw) =>
      raw.replace(
        /\{\{slack:([^}]+)\}\}/g,
        (_, key: string) => rootOf(key).permalink
      ),
  });
  const at =
    item.draft.source === "slack"
      ? new Date(Number(ts) * 1000).toISOString()
      : item.draft.at;
  return {
    event: { id: item.id, at, ...event } satisfies CorpusEvent,
    gold: item.gold,
  };
});

const subjects = new Set<string>();
for (const { event } of built) {
  if (event.source === "slack") {
    if (subjects.has(event.subject)) {
      throw new Error(`duplicate slack subject ${event.subject}`);
    }
    subjects.add(event.subject);
  }
}

built.sort((left, right) =>
  left.event.at === right.event.at
    ? left.event.id.localeCompare(right.event.id)
    : left.event.at.localeCompare(right.event.at)
);

export const corpus: readonly CorpusEvent[] = built.map(({ event }) => event);

export const labels: Readonly<Record<string, Gold>> = Object.fromEntries(
  built.map(({ event, gold }) => [event.id, gold])
);

export const gold: Readonly<Record<string, string | null>> = Object.fromEntries(
  built.map(({ event, gold: label }) => [event.id, label.story])
);

export const storyIndex = stories.map(({ drafts, ...meta }) => ({
  ...meta,
  events: drafts.length,
}));

export const memberships = (id: string): readonly string[] => {
  const label = labels[id];
  if (!label) {
    throw new Error(`unknown event ${id}`);
  }
  return label.story === null ? label.touches : [label.story];
};

export const sameStory = (a: string, b: string) => {
  const left = new Set(memberships(a));
  return memberships(b).some((story) => left.has(story));
};
