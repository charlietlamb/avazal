import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import type { AgentChoice } from "@avazal/schema/tasks/agent-claim";
import { STATE_LABELS } from "@/tasks/agents/agent-keys";
import { harnessName } from "@/tasks/agents/agent-text";

const IDENTITIES = "Identities";

const WORDS = /\s+/;

export interface PickGroup {
  readonly choices: readonly AgentChoice[];
  readonly harness: HarnessId | null;
  readonly id: string;
  readonly meta: string | null;
  readonly name: string;
  readonly threads: readonly AgentChoice[];
}

const sectionOf = ({ profile }: AgentChoice) =>
  harnessName(profile.harness) ?? IDENTITIES;

const projectsMeta = (choices: readonly AgentChoice[]) => {
  const labels = new Set(
    choices.flatMap(({ target }) => (target === null ? [] : [target.label]))
  );
  if (labels.size <= 1) {
    return [...labels][0] ?? null;
  }
  return `${labels.size} projects`;
};

const byName = (left: AgentChoice, right: AgentChoice) =>
  (left.target?.label ?? "").localeCompare(right.target?.label ?? "") ||
  Number(left.profile.captain !== null) -
    Number(right.profile.captain !== null) ||
  left.profile.name.localeCompare(right.profile.name);

export const pickGroups = (
  choices: readonly AgentChoice[]
): readonly PickGroup[] => {
  const sections = Map.groupBy(choices, sectionOf);
  return [...sections.entries()]
    .toSorted(([left], [right]) => left.localeCompare(right))
    .map(([name, held]) => {
      const agents = held.filter(({ thread }) => thread === undefined);
      return {
        choices: agents.toSorted(byName),
        harness: held[0]?.profile.harness ?? null,
        id: name,
        meta: projectsMeta(agents),
        name,
        threads: held.filter(({ thread }) => thread !== undefined),
      };
    });
};

const searchText = (choice: AgentChoice) =>
  (choice.thread === undefined
    ? [choice.profile.name, sectionOf(choice), choice.target?.label]
    : [choice.thread.title, choice.target?.label]
  )
    .join(" ")
    .toLowerCase();

export const pickMatches = (choice: AgentChoice, query: string) => {
  const text = searchText(choice);
  return query
    .toLowerCase()
    .split(WORDS)
    .every((word) => text.includes(word));
};

const crewMeta = (crew: number) => (crew === 0 ? "no crew" : `${crew} crew`);

export const pickName = (
  { profile, target, thread }: AgentChoice,
  nested: boolean
) => {
  if (thread !== undefined) {
    return thread.title;
  }
  return nested && profile.captain === null && target !== null
    ? target.label
    : profile.name;
};

const hasCaptains = ({ profile }: AgentChoice) =>
  profile.harness !== null && HARNESS_INFO[profile.harness].captains;

export const pickMeta = (choice: AgentChoice, nested: boolean) => {
  const { profile, target, thread } = choice;
  if (thread !== undefined) {
    return STATE_LABELS[thread.state];
  }
  if (!nested) {
    return (
      target?.label ??
      (sectionOf(choice) === profile.name ? null : sectionOf(choice))
    );
  }
  if (profile.captain !== null) {
    return `Captain · ${crewMeta(profile.captain.crew)}`;
  }
  if (target === null) {
    return null;
  }
  return hasCaptains(choice) ? "No captain" : "Project";
};
