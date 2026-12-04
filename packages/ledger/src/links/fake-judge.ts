import { Effect, Layer } from "effect";
import { type JudgeQuestion, LinkJudge } from "./judge";
import { hedgeCue } from "./mention-patterns";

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

const pullNumber = /\/pull\/(\d+)$/u;
const groupName = /^(g\d+)_/u;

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
    (hedgeCue.test(source) ? 0.4 : 0);
  return Math.min(0.97, Math.max(0.03, score));
};

const identityAnswer = (
  actor: Record<string, unknown>,
  candidate: Record<string, unknown>
) => {
  const displayed = Array.isArray(actor.names)
    ? actor.names.map((entry) => String(entry).trim().toLowerCase())
    : [];
  const target = String(candidate.name).toLowerCase();
  const spelled = candidate.commitEmailSpellsTheirName === true;
  const conflicted =
    displayed.length > 0 && !displayed.includes(target) && spelled;
  const named = displayed.includes(target) || spelled;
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

const fakeChoice = (state: unknown, question: JudgeQuestion) => {
  const options = Object.keys(question.criteria);
  const scores = fakeAnswers(
    state,
    options.filter((option) => option !== "none")
  );
  const odds = options.map((option) => {
    const p = scores[option];
    return p === undefined ? 1 : p / (1 - p);
  });
  const total = odds.reduce((sum, value) => sum + value, 0);
  return Object.fromEntries(
    options.map((option, i) => [
      `${question.name}/${option}`,
      (odds[i] ?? 0) / total,
    ])
  );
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
          answers: Object.assign(
            fakeAnswers(
              state,
              questions.flatMap((q) => (q.type === "choice" ? [] : [q.name]))
            ),
            ...questions
              .filter((q) => q.type === "choice")
              .map((q) => fakeChoice(state, q))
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
