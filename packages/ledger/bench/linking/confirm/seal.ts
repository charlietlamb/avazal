import { createHash } from "node:crypto";
import type { Corpus } from "../corpus";

interface Seal {
  readonly counts: {
    readonly events: number;
    readonly links: number;
    readonly relations: Readonly<Record<string, number>>;
    readonly workItems: number;
  };
  readonly createdAt: string;
  readonly generator: string;
  readonly sha256: string;
}

const canonical = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(canonical);
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, entry]) => entry !== undefined)
        .sort(([a], [b]) => Number(a > b) - Number(a < b))
        .map(([key, entry]) => [key, canonical(entry)])
    );
  }
  return value;
};

const byText = <T>(items: readonly T[]) =>
  items
    .map((item) => JSON.stringify(canonical(item)))
    .sort((a, b) => Number(a > b) - Number(a < b));

export const corpusHash = ({
  events,
  links,
  shared,
  workItems,
  people,
  actors,
}: Corpus) =>
  createHash("sha256")
    .update(
      JSON.stringify({
        actors: byText(actors),
        people: byText(people),
        events: events.map((event) => canonical(event)),
        links: byText(links),
        shared: byText(shared),
        workItems: byText(workItems),
      })
    )
    .digest("hex");

export const relationCounts = (corpus: Corpus) => {
  const counts: Record<string, number> = {};
  for (const { rel } of corpus.links) {
    const name = rel ?? "none";
    counts[name] = (counts[name] ?? 0) + 1;
  }
  return counts;
};

export const sealOf = (
  corpus: Corpus,
  generator: string,
  createdAt: string
): Seal => ({
  generator,
  createdAt,
  sha256: corpusHash(corpus),
  counts: {
    events: corpus.events.length,
    links: corpus.links.length,
    workItems: corpus.workItems.length,
    relations: relationCounts(corpus),
  },
});
