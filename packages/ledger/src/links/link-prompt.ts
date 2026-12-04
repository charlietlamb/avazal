import type { Candidate, Group } from "./candidates";
import type { JudgeQuestion } from "./judge";

export interface JudgeShape {
  readonly context: "lean" | "rich";
  readonly question: "pairwise" | "choice" | "choice-both";
  readonly scope?: boolean;
}

const defaultJudgeShape: JudgeShape = {
  context: "lean",
  question: "pairwise",
};

export const shapeVersion = ({ context, question, scope }: JudgeShape) =>
  context === "lean" && question === "pairwise" && !scope
    ? "prompts@2"
    : `prompts@3-${context}-${question}${scope ? "-scope" : ""}`;

export interface Packed {
  readonly names: readonly (readonly [
    group: number,
    candidate: number,
    keys: readonly string[],
  ])[];
  readonly questions: JudgeQuestion[];
  readonly state: Record<string, unknown>;
}

const HOUR = 3_600_000;
const sourcePrefix = /^[a-z]+:/u;
const day = (at: number) => new Date(at).toISOString().slice(0, 10);
const clip = (value: string, max: number) =>
  value.length > max ? `${value.slice(0, max)}…` : value;

const kindName = {
  pr: "pull request",
  ticket: "ticket",
  thread: "Slack thread",
  deploy: "deploy",
};

const linkCriteria = {
  true: "The source discusses, demos, requests changes to, or delivers exactly the work in this candidate: the same change, not merely the same product area, repository, team or vocabulary. A matching PR number, link or key in the source or an attached file's caption counts as strong evidence when nothing contradicts it.",
  false:
    "The source is about different work, only shares wording or area, explicitly says the candidate is unrelated or separate, or the evidence is insufficient to tell.",
};

const scopeCriteria = {
  true: "Both name the same audience, customer segment, platform, environment or team, or at least one of them names no such scope.",
  false:
    "They name different audiences, customer segments, platforms, environments or teams, even when the feature itself is the same.",
};

const scopeQuestion = (key: string, name: string): JudgeQuestion => ({
  name: `${name}_scope`,
  instructions: `Compare only the scope of source ${key} and ${name}: who or what each one is for, such as an audience, customer segment, platform, environment or team, possibly described in different words. Is the scope compatible?`,
  criteria: scopeCriteria,
});

const NONE = "none";

const shared = (a: ReadonlySet<string>, b: ReadonlySet<string>) =>
  [...a].filter((value) => b.has(value)).length;

const candidateCard = (group: Group, candidate: Candidate, rich: boolean) => {
  const { target } = candidate;
  const lean = {
    kind: kindName[group.kind],
    subject: target.subject.replace(sourcePrefix, ""),
    title: clip(target.title, 160),
    description: clip(target.body.trim(), rich ? 700 : 400),
    opened: day(target.first),
    state:
      target.terminalAt === undefined
        ? "open"
        : `closed ${day(target.terminalAt)}`,
  };
  return rich
    ? {
        ...lean,
        hoursFromSourceStart: Math.round(
          (target.first - group.source.first) / HOUR
        ),
        sharedParticipants: shared(group.source.people, target.people),
        alreadyLinkedWork: group.related?.(target.subject) ?? [],
      }
    : lean;
};

const sourceCard = (group: Group, rich: boolean) => {
  const { source } = group;
  const lean = {
    kind: kindName[source.kind],
    started: day(source.first),
    text: clip(source.text.trim(), rich ? 2500 : 1500),
  };
  return rich
    ? {
        ...lean,
        lastActivity: day(source.last),
        participants: source.people.size,
        alreadyLinkedWork: group.related?.(source.subject) ?? [],
      }
    : lean;
};

const choiceQuestion = (
  key: string,
  names: readonly string[],
  suffix: string
): JudgeQuestion => ({
  name: `${key}_pick${suffix}`,
  type: "choice",
  instructions: `Which candidate in ${key} is source ${key} about the same piece of work as? Answer ${NONE} when no candidate is the same work or the evidence is insufficient.`,
  criteria: Object.fromEntries([
    ...names.map((name) => [
      name,
      `Source ${key} is about the same change as ${name}, not merely the same area, repository or vocabulary.`,
    ]),
    [NONE, "No candidate is the same work, or the evidence cannot tell."],
  ]),
});

export const packGroups = (
  groups: readonly Group[],
  perGroup: number,
  shape: JudgeShape = defaultJudgeShape
): Packed => {
  const rich = shape.context === "rich";
  const state: Record<string, unknown> = {};
  const questions: JudgeQuestion[] = [];
  const names: [number, number, string[]][] = [];
  groups.forEach((group, g) => {
    const key = `g${g + 1}`;
    const listed = group.candidates.slice(0, perGroup);
    const named = listed.map((_, c) => `${key}_candidate_${c + 1}`);
    const candidates = Object.fromEntries(
      listed.map((candidate, c) => [
        named[c],
        candidateCard(group, candidate, rich),
      ])
    );
    state[key] = { source: sourceCard(group, rich), candidates };
    if (shape.question === "pairwise") {
      named.forEach((name, c) => {
        const asked = [
          {
            name,
            instructions: `Evaluate only ${name} against source ${key}. Is source ${key} about the same piece of work as ${name}?`,
            criteria: linkCriteria,
          },
          ...(shape.scope ? [scopeQuestion(key, name)] : []),
        ];
        names.push([g, c, asked.map((question) => question.name)]);
        questions.push(...asked);
      });
      return;
    }
    const picks = [choiceQuestion(key, named, "")];
    if (shape.question === "choice-both") {
      picks.push(choiceQuestion(key, [...named].reverse(), "_reversed"));
    }
    questions.push(...picks);
    named.forEach((name, c) => {
      names.push([g, c, picks.map((pick) => `${pick.name}/${name}`)]);
    });
  });
  return { state, questions, names };
};
