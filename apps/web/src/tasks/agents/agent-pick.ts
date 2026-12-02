import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import type { AgentChoice } from "@avazal/schema/tasks/agent-claim";
import { harnessName } from "@/tasks/agents/agent-text";

const IDENTITIES = "Identities";

export interface PickGroup {
  readonly choices: readonly AgentChoice[];
  readonly harness: HarnessId | null;
  readonly id: string;
  readonly meta: string | null;
  readonly name: string;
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
  left.profile.name.localeCompare(right.profile.name);

export const pickGroups = (
  choices: readonly AgentChoice[]
): readonly PickGroup[] => {
  const sections = Map.groupBy(choices, sectionOf);
  return [...sections.entries()]
    .toSorted(([left], [right]) => left.localeCompare(right))
    .map(([name, held]) => ({
      choices: held.toSorted(byName),
      harness: held[0]?.profile.harness ?? null,
      id: name,
      meta: projectsMeta(held),
      name,
    }));
};

export const pickMatches = (choice: AgentChoice, query: string) => {
  const needle = query.trim().toLowerCase();
  return [choice.profile.name, sectionOf(choice), choice.target?.label ?? ""]
    .join(" ")
    .toLowerCase()
    .includes(needle);
};

const crewMeta = (crew: number) => (crew === 0 ? "no crew" : `${crew} crew`);

export const pickName = ({ profile, target }: AgentChoice, nested: boolean) =>
  nested && profile.captain === null && target !== null
    ? target.label
    : profile.name;

export const pickMeta = (choice: AgentChoice, nested: boolean) => {
  const { profile, target } = choice;
  if (!nested) {
    return (
      target?.label ??
      (sectionOf(choice) === profile.name ? null : sectionOf(choice))
    );
  }
  if (profile.captain !== null) {
    return `Captain · ${crewMeta(profile.captain.crew)}`;
  }
  return target === null ? null : "Project";
};
