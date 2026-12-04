import type { Rng } from "../prng";

export interface Term {
  readonly plain: readonly string[];
  readonly tech: string;
}

export interface Lexicon {
  readonly channels: readonly string[];
  readonly codes: readonly string[];
  readonly objects: readonly Term[];
  readonly quals: readonly Term[];
  readonly repos: readonly string[];
  readonly verbs: readonly Term[];
}

export interface Concept {
  readonly object: Term;
  readonly qual: Term;
  readonly verb: Term;
}

export type Part = keyof Concept;

export const parseTerms = (text: string): Term[] =>
  text
    .trim()
    .split("\n")
    .map((line) => {
      const [tech = "", ...plain] = line.split("|");
      return { tech, plain };
    });

export const conceptsOf = (lex: Lexicon): Concept[] =>
  lex.objects.flatMap((object) =>
    lex.verbs.flatMap((verb) =>
      lex.quals.map((qual) => ({ object, qual, verb }))
    )
  );

export const titleOf = ({ verb, object, qual }: Concept) =>
  `${verb.tech} ${object.tech} ${qual.tech}`;

export const phrase = (rng: Rng, concept: Concept, parts: readonly Part[]) =>
  parts.map((part) => rng.pick(concept[part].plain)).join(" ");
