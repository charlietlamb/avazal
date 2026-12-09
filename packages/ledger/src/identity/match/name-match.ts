import { MATCH_RULES, type NameSignal } from "./match-rules";

export interface NameMatch {
  readonly key?: string;
  readonly signal: NameSignal;
}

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

const pairMatch = (
  left: readonly string[],
  right: readonly string[]
): NameMatch | undefined => {
  if (sameTokens(left, right)) {
    return { signal: "fullname", key: left.join(" ") };
  }
  if (spellsHandle(left, right)) {
    return { signal: "handle", key: left.join(" ") };
  }
  const [first] = left;
  if (long(first) && first === right[0]) {
    return { signal: "firstname", key: first };
  }
  const [other] = right;
  if (long(first) && other !== first && other?.startsWith(first)) {
    return { signal: "nameprefix", key: first };
  }
  const initials = initialsOf(left);
  if (initials && right.some((token) => token === initials)) {
    return { signal: "initials" };
  }
};

const strength = ({ signal }: NameMatch) => MATCH_RULES.weights[signal];

export const holdsName = (names: readonly string[], key: string) => {
  const wanted = key.split(" ");
  return names
    .map(nameTokens)
    .some((tokens) =>
      wanted.length > 1
        ? tokens.join(" ") === key || spellsHandle(wanted, tokens)
        : tokens.some((token) => token.startsWith(key))
    );
};

export const nameMatch = (
  left: readonly string[],
  right: readonly string[]
): NameMatch | undefined =>
  left
    .flatMap((one) =>
      right.flatMap((other) => {
        const [a, b] = [nameTokens(one), nameTokens(other)];
        return [pairMatch(a, b), pairMatch(b, a)].filter(
          (found): found is NameMatch => found !== undefined
        );
      })
    )
    .reduce<NameMatch | undefined>(
      (best, found) =>
        best === undefined || strength(found) > strength(best) ? found : best,
      undefined
    );

export const nameSignal = (left: readonly string[], right: readonly string[]) =>
  nameMatch(left, right)?.signal;
