import { Clarify } from "@avazal/schema/ambient/triggers/describe";
import { Either } from "effect";
import type { NamedChannel } from "./directory";

const MAX_CHOICES = 8;

interface Named {
  readonly id: string;
  readonly name: string;
}

export type Resolution<A> = Either.Either<A, Clarify>;

export type Resolver<A> = (word: string) => Resolution<A>;

export const clarify = (question: string, choices: readonly string[] = []) =>
  Clarify.make({ question, choices: choices.slice(0, MAX_CHOICES) });

const SIGIL = /^[#@]/;

export const normalise = (word: string) =>
  word.trim().replace(SIGIL, "").toLowerCase();

export const findNamed = <A extends Named>(
  entries: readonly A[],
  word: string
): readonly A[] => {
  const wanted = normalise(word);
  const exact = entries.filter(
    ({ id, name }) => id === word.trim() || normalise(name) === wanted
  );
  return exact.length > 0
    ? exact
    : entries.filter(({ name }) => normalise(name).includes(wanted));
};

export const pickNamed = <A extends Named>(
  noun: string,
  label: (entry: A) => string,
  entries: readonly A[],
  word: string
): Resolution<A> => {
  const found = findNamed(entries, word);
  const [only, second] = found;
  if (only === undefined) {
    return Either.left(clarify(`I couldn't find a ${noun} called "${word}".`));
  }
  return second === undefined
    ? Either.right(only)
    : Either.left(
        clarify(`Which ${noun} did you mean by "${word}"?`, found.map(label))
      );
};

export const pickChannel = (
  channels: readonly NamedChannel[],
  word: string
): Resolution<NamedChannel> =>
  pickNamed("channel", ({ name }) => `#${name}`, channels, word);
