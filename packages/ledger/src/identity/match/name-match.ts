import { MATCH_RULES, type NameSignal } from "./match-rules";

const MARKS = /\p{M}/gu;
const CAMEL = /([a-z])([A-Z])/g;
const SEPARATOR = /[^\p{L}]+/u;

const nameTokens = (name: string) =>
  name
    .replace(CAMEL, "$1 $2")
    .normalize("NFKD")
    .replace(MARKS, "")
    .toLowerCase()
    .split(SEPARATOR)
    .filter((token) => token !== "");

const sameTokens = (left: readonly string[], right: readonly string[]) =>
  left.length > 1 &&
  left.length === right.length &&
  left.every((token) => right.includes(token));

const long = (token: string | undefined): token is string =>
  token !== undefined && token.length >= MATCH_RULES.minToken;

const spellsHandle = (name: readonly string[], login: readonly string[]) => {
  const [first, last] = [name[0], name.at(-1)];
  const [handle] = login;
  if (
    name.length < 2 ||
    login.length !== 1 ||
    !long(first) ||
    !long(last) ||
    handle?.startsWith(first) !== true
  ) {
    return false;
  }
  const gap = handle.indexOf(last, first.length) - first.length;
  return (
    (gap === 0 || gap === 1) && handle.length - first.length - last.length <= 2
  );
};

const initialsOf = (tokens: readonly string[]) =>
  tokens.length > 1 ? tokens.map((token) => token[0]).join("") : undefined;

const pairSignal = (
  left: readonly string[],
  right: readonly string[]
): NameSignal | undefined => {
  if (sameTokens(left, right)) {
    return "fullname";
  }
  if (spellsHandle(left, right)) {
    return "handle";
  }
  const [first] = left;
  if (long(first) && first === right[0]) {
    return "firstname";
  }
  if (
    left.some(
      (token) =>
        long(token) &&
        right.some((other) => other !== token && other.startsWith(token))
    )
  ) {
    return "nameprefix";
  }
  const initials = initialsOf(left);
  if (initials && right.some((token) => token === initials)) {
    return "initials";
  }
};

const strength = (signal: NameSignal) => MATCH_RULES.weights[signal];

export const nameSignal = (
  left: readonly string[],
  right: readonly string[]
): NameSignal | undefined =>
  left
    .flatMap((one) =>
      right.flatMap((other) => {
        const [a, b] = [nameTokens(one), nameTokens(other)];
        return [pairSignal(a, b), pairSignal(b, a)].filter(
          (signal): signal is NameSignal => signal !== undefined
        );
      })
    )
    .reduce<NameSignal | undefined>(
      (best, signal) =>
        best === undefined || strength(signal) > strength(best) ? signal : best,
      undefined
    );
