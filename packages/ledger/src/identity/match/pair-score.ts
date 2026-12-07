import { MATCH_RULES, type MatchSignal } from "./match-rules";
import { nameSignal } from "./name-match";
import { photoDistance } from "./photo-print";

export interface MatchProfile {
  readonly actor: string;
  readonly emails: readonly string[];
  readonly names: readonly string[];
  readonly photo?: string;
}

export interface PairScore {
  readonly confidence: number;
  readonly signals: readonly MatchSignal[];
}

const NOREPLY = /@users\.noreply\.github\.com$/;

export const providerOf = (actor: string) => actor.split(":")[0] ?? actor;

export const normalEmail = (email: string) => {
  const trimmed = email.trim().toLowerCase();
  return trimmed.includes("@") && !NOREPLY.test(trimmed) ? trimmed : undefined;
};

const photoSignal = (left?: string, right?: string) => {
  if (left === undefined || right === undefined) {
    return;
  }
  const distance = photoDistance(left, right);
  return MATCH_RULES.photo.find(({ within }) => distance <= within)?.signal;
};

const STRONG: ReadonlySet<MatchSignal> = new Set(MATCH_RULES.strong);

export const pairScore = (
  left: MatchProfile,
  right: MatchProfile
): PairScore | undefined => {
  if (providerOf(left.actor) === providerOf(right.actor)) {
    return;
  }
  const shared = left.emails.some((email) => right.emails.includes(email));
  const signals = [
    shared ? "email" : undefined,
    photoSignal(left.photo, right.photo),
    nameSignal(left.names, right.names),
  ].filter((signal): signal is MatchSignal => signal !== undefined);
  if (!signals.some((signal) => STRONG.has(signal))) {
    return;
  }
  const confidence =
    1 -
    signals.reduce(
      (miss, signal) => miss * (1 - MATCH_RULES.weights[signal]),
      1
    );
  return confidence >= MATCH_RULES.suggestAt
    ? { confidence: Math.round(confidence * 1000) / 1000, signals }
    : undefined;
};
