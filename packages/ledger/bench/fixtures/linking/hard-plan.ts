import { FIXTURE_TODAY_START } from "../fixture-event";
import { DAY, MINUTE } from "../fixture-topics";
import type { Pull } from "./hard-github";
import { type Person, rosterOf } from "./hard-roster";
import { sample } from "./hard-sample";
import type { HardCategory } from "./hard-set";
import {
  AREAS,
  type Channel,
  HOT_ORG,
  ORG_COUNT,
  repoOf,
  type World,
  worldOf,
} from "./hard-world";
import type { Concept, PhraseBook, Qualifier } from "./phrase-book";
import { devPhrases } from "./phrases-dev";
import { testPhrases } from "./phrases-test";

const slots: readonly HardCategory[] = [
  "explicit-url",
  "closing-key",
  "caption-pr",
  "paraphrase-ticket",
  "closing-key",
  "caption-pr",
  "long-thread",
  "paraphrase-ticket",
  "agent-session",
  "caption-pr",
  "explicit-url",
  "closing-key",
  "paraphrase-ticket",
  "no-evidence",
  "caption-pr",
  "agent-session",
  "closing-key",
  "long-thread",
  "paraphrase-ticket",
  "explicit-url",
];

export const HARD_ORIGIN = Date.parse(FIXTURE_TODAY_START) - 58 * DAY;
const START_WINDOW_MINUTES = 50 * 24 * 60;

export interface Plan {
  readonly area: number;
  readonly author: Person;
  readonly book: PhraseBook;
  readonly category: HardCategory;
  readonly channel: Channel;
  readonly concept: Concept;
  readonly conceptIndex: number;
  readonly id: string;
  readonly lead: Person;
  readonly n: number;
  readonly pair: number;
  readonly pull: Pull;
  readonly qualifier: Qualifier;
  readonly reviewer: Person;
  readonly split: "dev" | "test";
  readonly start: number;
  readonly ticketKey: string;
  readonly world: World;
}

export const conceptOf = (book: PhraseBook, index: number): Concept => {
  const area = book.concepts[index % AREAS] as readonly Concept[];
  return area[Math.floor(index / AREAS) % area.length] as Concept;
};

export const conceptCount = (book: PhraseBook) =>
  book.concepts.reduce((total, area) => total + area.length, 0);

export const planOf = (n: number): Plan => {
  const split = n % 2 === 0 ? "dev" : "test";
  const slot = Math.floor(n / 2);
  const book = split === "dev" ? devPhrases : testPhrases;
  const pairs = conceptCount(book) * book.qualifiers.length;
  const pair = (slot * 37) % pairs;
  const concepts = conceptCount(book);
  const org =
    sample(n, 1, 100) < 70 ? HOT_ORG : 1 + sample(n, 2, ORG_COUNT - 1);
  const world = worldOf(org);
  const area = (pair % concepts) % AREAS;
  const roster = rosterOf(org);
  const author = roster[sample(n, 3, roster.length)] as Person;
  const others = roster.filter((person) => person !== author);
  return {
    n,
    split,
    book,
    world,
    area,
    pair,
    id: `hard-w${n.toString().padStart(4, "0")}`,
    category: slots[slot % slots.length] as HardCategory,
    conceptIndex: pair % concepts,
    concept: conceptOf(book, pair % concepts),
    qualifier: book.qualifiers[Math.floor(pair / concepts)] as Qualifier,
    channel: world.channels[area] as Channel,
    author,
    reviewer: others[sample(n, 5, others.length)] as Person,
    lead: others[sample(n, 6, others.length)] as Person,
    pull: { repo: repoOf(world, area), number: 2100 + 7 * n },
    ticketKey: `${world.teams[area]}-${40 + 4 * n}`,
    start: HARD_ORIGIN + sample(n, 4, START_WINDOW_MINUTES) * MINUTE,
  };
};
