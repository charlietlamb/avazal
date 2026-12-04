import { Effect, Layer } from "effect";
import { LinkJudge } from "./judge";

const trigrams = (value: string) => {
  const text = value.toLowerCase().replaceAll(/[^a-z0-9]+/gu, " ");
  const out = new Set<string>();
  for (let i = 0; i + 3 <= text.length; i++) {
    out.add(text.slice(i, i + 3));
  }
  return out;
};

const jaccard = (a: ReadonlySet<string>, b: ReadonlySet<string>) => {
  let both = 0;
  for (const gram of a) {
    both += b.has(gram) ? 1 : 0;
  }
  return both / Math.max(1, Math.min(a.size, b.size));
};

const hedge = /\b(?:unrelated|separate|ignore me|not related|different)\b/iu;
const pullNumber = /\/pull\/(\d+)$/u;
const groupName = /^(g\d+)_/u;
const nameSeparators = /[._-]+/gu;

const record = (value: unknown) =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : {};

const linkAnswer = (source: string, candidate: Record<string, unknown>) => {
  const subject = String(candidate.subject ?? "");
  const number = pullNumber.exec(subject)?.[1];
  const numbered = number
    ? new RegExp(`\\b${number}\\b`, "u").test(source)
    : false;
  const similar = jaccard(
    trigrams(source),
    trigrams(`${candidate.title ?? ""} ${candidate.description ?? ""}`)
  );
  const score =
    0.04 +
    1.6 * similar +
    (numbered ? 0.45 : 0) -
    (hedge.test(source) ? 0.4 : 0);
  return Math.min(0.97, Math.max(0.03, score));
};

const identityAnswer = (
  actor: Record<string, unknown>,
  candidate: Record<string, unknown>
) => {
  const list = (value: unknown) =>
    Array.isArray(value)
      ? value.map((entry) => String(entry).trim().toLowerCase())
      : [];
  const target = String(candidate.name).toLowerCase();
  const displayed = list(actor.names);
  const emailed = [
    ...list(actor.claimedEmails),
    ...list(actor.verifiedEmails),
  ].map((email) => email.split("@")[0]?.replaceAll(nameSeparators, " "));
  const conflicted =
    displayed.length > 0 &&
    !displayed.includes(target) &&
    emailed.includes(target);
  const named = displayed.includes(target) || emailed.includes(target);
  const shared = Number(candidate.sharedWorkItems ?? 0);
  if (conflicted) {
    return 0.2;
  }
  const score = named
    ? 0.35 + Math.min(0.55, shared * 0.12)
    : 0.05 + Math.min(0.3, shared * 0.06);
  return Math.min(0.97, score);
};

export const fakeAnswers = (state: unknown, names: readonly string[]) => {
  const root = record(state);
  const answers: Record<string, number> = {};
  for (const name of names) {
    const group = groupName.exec(name)?.[1];
    if (group) {
      const entry = record(root[group]);
      const source = String(record(entry.source).text ?? "");
      answers[name] = linkAnswer(
        source,
        record(record(entry.candidates)[name])
      );
    } else {
      answers[name] = identityAnswer(
        record(root.actor),
        record(record(root.candidates)[name])
      );
    }
  }
  return answers;
};

export const FAKE_JUDGE_MODEL = "fake-judge@1";

export const FakeJudgeLive = Layer.succeed(
  LinkJudge,
  LinkJudge.of({
    model: FAKE_JUDGE_MODEL,
    decide: (state, questions) =>
      Effect.sync(() => {
        const input = JSON.stringify({ state, questions }).length;
        return {
          answers: fakeAnswers(
            state,
            questions.map((question) => question.name)
          ),
          model: FAKE_JUDGE_MODEL,
          usage: {
            inputTokens: Math.ceil(input / 4),
            outputTokens: 12 * questions.length,
          },
          costUsd: 0,
          ms: 0,
        };
      }),
  })
);
