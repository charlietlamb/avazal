import type { PersonRef } from "@/ledger/api/contract/person";
import { DAY_MS, TODAY_MS } from "@/ledger/api/mock/clock";
import {
  type EventSpec,
  ticketRef,
} from "@/ledger/api/mock/seed/event-builder";
import { charlie, dan, maya, priya } from "@/ledger/api/mock/seed/people";

const BULK_COUNT = 4000;
const OLDEST_DAYS = 30;
const MINUTE = 60_000;

const MODULUS = 2_147_483_647;

const random = (seed: number) => {
  let state = seed % MODULUS || 1;
  return () => {
    state = (state * 48_271) % MODULUS;
    return state / MODULUS;
  };
};

const PEOPLE: readonly [PersonRef, string, string][] = [
  [charlie, "U01", "charlietlamb"],
  [priya, "U02", "priyar"],
  [dan, "U03", "danokafor"],
  [maya, "U04", "maya"],
];

const CHANNELS = ["eng", "releases", "support", "design"];

const MESSAGES = [
  "can someone take a look at the flaky ingest test?",
  "pushed a fix for the retry window",
  "staging looks good from here",
  "who owns the webhook signing rotation?",
  "the backfill finished overnight",
  "moving standup to 10:15 today",
  "Acme asked for an update on search",
  "reverted the last deploy, investigating",
];

const TITLES = [
  "Batch writes for Slack backfill",
  "Cursor snapshots for the live log",
  "Trim chain payloads to 8k tokens",
  "Rotate webhook secrets",
  "People suggestions from email hints",
  "Faster event search",
  "Retry budget for agents",
  "Signed delivery receipts",
];

type Template = (context: {
  readonly key: string;
  readonly number: number;
  readonly person: readonly [PersonRef, string, string];
  readonly pick: <T>(items: readonly T[]) => T;
  readonly title: string;
}) => Omit<EventSpec, "id" | "at">;

const TEMPLATES: readonly Template[] = [
  ({ person: [person, user], pick, key }) => ({
    sourceId: "src_slack",
    type: "slack.message.posted",
    actor: `slack:user:T01:${user}`,
    person,
    subject: `slack:T01/C${user}/${key}`,
    title: "Message",
    text: pick(MESSAGES),
    data: { channel: pick(CHANNELS) },
  }),
  ({ person: [person, , login], number, title, key, pick }) => ({
    sourceId: "src_github",
    type: pick([
      "github.pull_request.opened",
      "github.pull_request.merged",
      "github.review.approved",
    ]),
    actor: `github:user:${login}`,
    person,
    subject: `github:pr/avazal/avazal/${number}`,
    title,
    url: `https://github.com/avazal/avazal/pull/${number}`,
    refs: [ticketRef(key, "fixes")],
    data: { repo: "avazal/avazal", number, key },
  }),
  ({ person: [person, , login], title, key, pick }) => ({
    sourceId: "src_linear",
    type: "linear.issue.moved",
    actor: `linear:user:${login}`,
    person,
    subject: `linear:${key}`,
    title,
    refs: [ticketRef(key)],
    data: {
      key,
      ...pick([
        { state: "In progress", stateType: "started" },
        { state: "In review", stateType: "started" },
        { state: "Done", stateType: "completed" },
      ]),
    },
  }),
  ({ pick, key }) => ({
    sourceId: "src_vercel",
    type: "vercel.deployment.succeeded",
    actor: "vercel:app:vercel",
    subject: `vercel:dpl_${key.toLowerCase()}`,
    title: "Deployed",
    refs: [ticketRef(key, "contains")],
    data: {
      project: pick(["api", "web"]),
      target: pick(["production", "staging"]),
    },
  }),
  ({ title, key }) => ({
    sourceId: "src_capy",
    type: "capy.session.finished",
    actor: "capy:app:capy",
    subject: `capy:session/${key.toLowerCase()}`,
    title,
    refs: [ticketRef(key)],
    data: { key },
  }),
];

const latestBulkTime = () => TODAY_MS - DAY_MS + 11 * 60 * MINUTE;

export const seedBulkEvents = (): EventSpec[] => {
  const next = random(412);
  const pick = <T>(items: readonly T[]): T =>
    items[Math.floor(next() * items.length)] as T;
  const span = latestBulkTime() - (TODAY_MS - OLDEST_DAYS * DAY_MS);
  return Array.from({ length: BULK_COUNT }, (_, index) => {
    const number = 900 + Math.floor(next() * 260);
    const key = `ENG-${300 + Math.floor(next() * 90)}`;
    const template = pick(TEMPLATES);
    const time = latestBulkTime() - Math.floor((index / BULK_COUNT) * span);
    return {
      ...template({
        person: pick(PEOPLE),
        number,
        key,
        title: pick(TITLES),
        pick,
      }),
      id: `evt_bulk${index.toString().padStart(5, "0")}`,
      at: new Date(time - (time % MINUTE)).toISOString(),
    };
  });
};
