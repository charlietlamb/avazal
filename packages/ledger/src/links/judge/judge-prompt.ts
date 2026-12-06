import type { JudgeQuestion } from "./link-judge";
import type { Ranked } from "./shortlist";
import type { WorkDoc } from "./work-doc";

const HOUR = 3_600_000;
const day = (at: number) => new Date(at).toISOString().slice(0, 10);
const clip = (value: string, max: number) =>
  value.length > max ? `${value.slice(0, max)}…` : value;

const SAME_WORK = {
  true: "The source discusses, requests, reviews, reports a problem with, or delivers exactly the work in this candidate: the same change or task, not merely the same product area, repository, team or vocabulary. A matching ticket key, PR number or link counts as strong evidence when nothing contradicts it.",
  false:
    "The source is about different work, only shares wording or area, says the candidate is unrelated, or the evidence is insufficient to tell.",
};

const SEVERAL = {
  true: "The conversation covers two or more separate pieces of work, like a standup, a deploy or release digest, a weekly summary, or a thread that switches to an unrelated topic.",
  false:
    "The conversation is about one piece of work, even when it names that work's pull request, ticket and deploy.",
};

const SOURCE = "source";

export const severalOf = (name: string) => `${name}_several`;

const severalQuestion = (name: string, subject: string) => ({
  name: severalOf(name),
  instructions: `Does the ${subject} conversation cover several separate pieces of work?`,
  criteria: SEVERAL,
});

const PRODUCER = /^[a-z]+:/u;
const PULL_PATH = /^[^/]+\/[^/]+\/pull\//u;

const refOf = (doc: WorkDoc) =>
  doc.subject.replace(PRODUCER, "").replace(PULL_PATH, "#");

const sourceCard = (doc: WorkDoc) => ({
  kind: doc.kind,
  started: day(doc.first),
  title: clip(doc.title, 200),
  conversation: clip(doc.lines.join("\n"), 3000),
});

const candidateCard = (source: WorkDoc, ranked: Ranked) => ({
  kind: ranked.doc.kind,
  ref: refOf(ranked.doc),
  title: clip(ranked.doc.title, 200),
  content: clip(ranked.doc.lines.join("\n"), 900),
  opened: day(ranked.doc.first),
  state: ranked.doc.state ?? "open",
  hoursFromSourceStart: Math.round((ranked.doc.first - source.first) / HOUR),
  sharedParticipants: ranked.sharedPeople,
  namedBySource: ranked.cited,
});

export interface Packed {
  readonly questions: JudgeQuestion[];
  readonly several: ReadonlyMap<WorkDoc, string>;
  readonly state: Record<string, unknown>;
  readonly targets: ReadonlyMap<string, WorkDoc>;
}

export const packed = (source: WorkDoc, ranked: readonly Ranked[]): Packed => {
  const named = ranked.map((item, index) => [`c${index + 1}`, item] as const);
  return {
    state: {
      source: sourceCard(source),
      candidates: Object.fromEntries(
        named.map(([name, item]) => [name, candidateCard(source, item)])
      ),
    },
    questions: [
      ...named.map(([name]) => ({
        name,
        instructions: `Is the source about the same piece of work as candidate ${name}?`,
        criteria: SAME_WORK,
      })),
      ...(source.kind === "thread" ? [severalQuestion(SOURCE, "source")] : []),
      ...named
        .filter(([, item]) => item.doc.kind === "thread")
        .map(([name]) => severalQuestion(name, `candidate ${name}`)),
    ],
    targets: new Map(named.map(([name, item]) => [name, item.doc])),
    several: new Map([
      [source, severalOf(SOURCE)],
      ...named.map(([name, item]) => [item.doc, severalOf(name)] as const),
    ]),
  };
};
