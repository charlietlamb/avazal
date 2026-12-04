import type { Group } from "../../src/links/candidates";
import type { JudgeQuestion } from "../../src/links/judge";
import { packGroups } from "../../src/links/link-prompt";

const relations = {
  implements: "The source does the work the candidate requests.",
  child_of: "The source is a constituent part of the candidate.",
  discusses:
    "The source is a conversation specifically about the candidate's work, including a report or follow-up directly tied to it.",
  ships: "The source delivers the candidate.",
  touches: "The source covers the candidate among several pieces of work.",
  refs: "The source points at the candidate as related but separate work.",
  mentions: "The source names the candidate without making another claim.",
} as const;

const facts = {
  subject:
    "Do they concern the same specific object or change, rather than just the same product area?",
  people: "Do the two events share a participant?",
  time: "Did the candidate activity occur close to the source event?",
  followUp:
    "Does the source report a problem caused by, or directly follow up on, this specific candidate?",
  object:
    "Does the source mention a distinctive object in the candidate, beyond general vocabulary?",
  none: "Is no relation supported, because they are separate or the available evidence is insufficient?",
} as const;

const HOUR = 3_600_000;

export const packGeneric = (group: Group) => {
  const { state, names } = packGroups([group], group.candidates.length, {
    context: "rich",
    question: "pairwise",
  });
  const evidence = Object.fromEntries(
    names.flatMap(([, index, [name]]) => {
      const target = group.candidates[index]?.target;
      if (!(target && name)) {
        return [];
      }
      return [
        [
          name,
          {
            hoursSinceMerge:
              target.mergedAt === undefined
                ? null
                : (group.source.first - target.mergedAt) / HOUR,
          },
        ],
      ];
    })
  );
  const questions = names.flatMap(([, , [name]]): JudgeQuestion[] => {
    if (!name) {
      return [];
    }
    const compare = `Compare g1.source with g1.candidates.${name} and eventTiming.${name} only.`;
    return [
      ...Object.entries(facts).map(([fact, question]) => ({
        name: `${name}_${fact}`,
        instructions: `${compare} ${question}`,
        criteria: {
          true: "The evidence supports this statement.",
          false:
            "The evidence contradicts or does not establish this statement.",
        },
      })),
      {
        name: `${name}_relation`,
        type: "choice",
        instructions: `${compare} Which one relation best describes the source's link to the candidate?`,
        criteria: relations,
      },
    ];
  });
  const enrichedState: Record<string, unknown> = {
    ...state,
    eventTiming: evidence,
  };
  return { state: enrichedState, names, questions };
};

const probability = (
  answers: Readonly<Record<string, number>>,
  key: string
) => {
  const p = answers[key];
  return typeof p === "number" && p >= 0 && p <= 1 ? p : undefined;
};

export const genericScore = (
  answers: Readonly<Record<string, number>>,
  name: string
) => {
  const [subject, people, time, followUp, object, none] = Object.keys(
    facts
  ).map((fact) => probability(answers, `${name}_${fact}`));
  if (
    [subject, people, time, followUp, object, none].some((p) => p === undefined)
  ) {
    return;
  }
  const ranked = Object.keys(relations).map((rel) => ({
    rel,
    p: probability(answers, `${name}_relation/${rel}`),
  }));
  if (ranked.some(({ p }) => p === undefined)) {
    return;
  }
  const top = ranked.sort((a, b) => (b.p ?? 0) - (a.p ?? 0))[0];
  if (!top || top.p === undefined) {
    return;
  }
  const content = Math.max(subject ?? 0, followUp ?? 0, object ?? 0);
  const context = ((people ?? 0) + (time ?? 0)) / 2;
  return {
    rel: top.rel,
    p: Math.min(1 - (none ?? 1), top.p, 0.8 * content + 0.2 * context),
  };
};
