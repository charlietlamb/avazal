import {
  type AgentIdentity,
  HANDLE_PATTERN,
  nameLooksTaken,
} from "@avazal/schema/agents/identity";

export const firstName = (name: string) => name.trim().split(" ")[0] ?? name;

export const handleTaken = (handle: string, workspace: string) =>
  `@${handle} is taken in ${workspace}. Try @${handle}-bot.`;

export const nameTaken = (name: string, workspace: string) =>
  `${name.trim()} is taken in ${workspace}.`;

export const nameProblem = ({
  name,
  others,
  owner,
  people,
  workspace,
}: {
  readonly name: string;
  readonly others: readonly AgentIdentity[];
  readonly owner: string;
  readonly people: readonly string[];
  readonly workspace: string;
}) => {
  const wanted = name.trim();
  if (wanted === "") {
    return "Give the identity a name.";
  }
  if (nameLooksTaken(wanted, [])) {
    return `${wanted} is reserved.`;
  }
  if (nameLooksTaken(wanted, people)) {
    return `That’s a teammate’s name. Pick one that reads as an agent, like ${firstName(owner)}’s agent.`;
  }
  return others.some(
    (other) => other.name.toLowerCase() === wanted.toLowerCase()
  )
    ? nameTaken(wanted, workspace)
    : undefined;
};

export const handleProblem = ({
  handle,
  others,
  workspace,
}: {
  readonly handle: string;
  readonly others: readonly AgentIdentity[];
  readonly workspace: string;
}) => {
  if (handle === "") {
    return "Pick a handle.";
  }
  if (!HANDLE_PATTERN.test(handle)) {
    return "Use 1 to 24 lowercase letters, numbers or dashes, starting with a letter.";
  }
  return others.some((other) => other.handle === handle)
    ? handleTaken(handle, workspace)
    : undefined;
};
