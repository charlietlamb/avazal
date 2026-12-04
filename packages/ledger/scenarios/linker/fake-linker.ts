import { Effect } from "effect";
import type {
  Assertion,
  CandidateEvent,
  LinkerInput,
  LinkerResult,
} from "./linker-contract";
import { blindWords } from "./words";

const workLanguage = /review|walkthrough|feedback/iu;

const relation = (from: CandidateEvent, to: CandidateEvent) => {
  if (from.type.startsWith("slack.")) {
    return to.type.startsWith("github.") &&
      workLanguage.test(eventContent(from))
      ? "discusses"
      : "mentions";
  }
  if (
    from.type.startsWith("github.pull_request.") &&
    to.type.startsWith("linear.")
  ) {
    return "fixes";
  }
  return "mentions";
};

const issueKey = /[A-Z][A-Z0-9]+-\d+/u;
const eventContent = (event: CandidateEvent) =>
  `${event.title} ${event.text ?? ""} ${JSON.stringify(event.data ?? {})}`;
const urlMatch = (content: string, target: CandidateEvent) =>
  target.url !== undefined && content.includes(target.url);
const keyMatch = (content: string, target: CandidateEvent) => {
  const key =
    target.subject.match(issueKey)?.[0] ?? target.title.match(issueKey)?.[0];
  return (
    target.type.startsWith("linear.") &&
    key !== undefined &&
    blindWords(content).has(key.toLocaleLowerCase("en-US"))
  );
};

const extractionMethod = (content: string, target: CandidateEvent) => {
  if (urlMatch(content, target)) {
    return "url";
  }
  return keyMatch(content, target) ? "key" : undefined;
};

const evidence = (
  from: string,
  to: string,
  rel: string,
  tier: "extracted" | "inferred",
  method: string,
  confidence: number
): Assertion => ({
  op: "assert",
  from,
  to,
  rel,
  tier,
  confidence,
  method,
  linkerVersion: "scenario-fallback@1",
  evidence: [],
});

const latest = (events: readonly CandidateEvent[]) => [
  ...new Map(events.map((event) => [event.subject, event])).values(),
];

const topicOverlap = (
  source: ReadonlySet<string>,
  target: ReadonlySet<string>
) =>
  [...source].filter((word) => target.has(word)).length /
  Math.max(5, Math.min(source.size, target.size));

const inferred = (input: LinkerInput) => {
  const targets = latest(input.events).filter((event) =>
    event.type.startsWith("github.pull_request.")
  );
  const candidates = input.events
    .filter((event) => event.type.startsWith("slack.") && event.text)
    .flatMap((from) => {
      const words = blindWords(eventContent(from));
      return targets
        .filter((to) => !urlMatch(eventContent(from), to))
        .map((to) => ({
          from: from.subject,
          to: to.subject,
          feature: topicOverlap(words, blindWords(eventContent(to))),
        }))
        .filter(({ feature }) => feature >= 0.13)
        .sort((a, b) => b.feature - a.feature)
        .slice(0, 3);
    });
  const best = new Map<string, (typeof candidates)[number]>();
  for (const candidate of candidates) {
    const key = JSON.stringify([candidate.from, candidate.to]);
    if ((best.get(key)?.feature ?? 0) < candidate.feature) {
      best.set(key, candidate);
    }
  }
  const decisions = [...best.values()].map((candidate) => {
    const judged = input.mode === "judge" && candidate.feature < 0.4;
    const confidence = judged
      ? Math.min(0.74, candidate.feature * 1.8)
      : candidate.feature;
    return { ...candidate, confidence, judged, accepted: confidence >= 0.34 };
  });
  const assertions = decisions
    .filter(({ accepted }) => accepted)
    .map(({ from, to, confidence, judged }) =>
      evidence(
        from,
        to,
        "discusses",
        "inferred",
        judged ? "fake-judge" : "score",
        confidence
      )
    );
  return {
    assertions,
    decisions,
    usage: { fakeEvaluations: decisions.filter(({ judged }) => judged).length },
  };
};

export const runFakeLinker = (
  input: LinkerInput
): Effect.Effect<LinkerResult> =>
  Effect.sync(() => {
    const subjects = latest(input.events);
    const extracted = input.events.flatMap((from) => {
      const content = eventContent(from);
      return subjects
        .filter((to) => from.subject !== to.subject)
        .flatMap((to) => {
          const method = extractionMethod(content, to);
          return method
            ? [
                evidence(
                  from.id,
                  to.subject,
                  relation(from, to),
                  "extracted",
                  method,
                  1
                ),
              ]
            : [];
        });
    });
    if (input.mode === "deterministic") {
      return {
        assertions: extracted,
        decisions: [],
        usage: { fakeEvaluations: 0 },
      };
    }
    const result = inferred(input);
    return { ...result, assertions: [...extracted, ...result.assertions] };
  }).pipe(Effect.withSpan("ScenarioLinker.fallback"));
