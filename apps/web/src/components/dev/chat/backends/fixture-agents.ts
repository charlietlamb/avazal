import { AgentIdentityId } from "@avazal/schema/agents/identity";
import { AgentConnectionId, AgentRunId } from "@avazal/schema/agents/runs/ids";
import { UserId } from "@avazal/schema/principal";
import {
  type AgentChoice,
  type AgentClaim,
  type AgentHandoffMode,
  type ChoiceThread,
  type ClaimPerson,
  type PastClaim,
  sameAgent,
} from "@avazal/schema/tasks/agent-claim";
import type { Task } from "@avazal/schema/tasks/tasks";
import { DateTime } from "effect";
import type { SurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import type { SourceStore } from "@/components/dev/chat/backends/fixture-fields";
import { later } from "@/components/dev/settle";
import { ApiError } from "@/lib/network/api";
import { replaceById } from "@/lib/replace-by-id";
import { choiceId, claimOf, pendingClaim } from "@/tasks/agents/agent-claim";

type AgentMethods = Pick<SurfacesBackend, "fetchAgentChoices" | "pickAgent">;

export type CaptainChange = "add" | "remove";

const LATENCY_MS = 150;
const DIRECTORY_LATENCY_MS = 250;
const NOT_FOUND = 404;
const BAD_REQUEST = 400;

export const FIXTURE_VIEWER: ClaimPerson = {
  id: UserId.make("user_charlie"),
  name: "Charlie Lamb",
};

export const FIXTURE_PRIYA: ClaimPerson = {
  id: UserId.make("user_priya"),
  name: "Priya Raman",
};

const connection = (name: string) => AgentConnectionId.make(`acred_${name}`);

const target = (id: string) => ({ id, label: id });

const captain = (
  id: string,
  name: string,
  emoji: string,
  background: string,
  crew: number
) => ({
  id,
  name,
  avatar: { background, emoji, picture: null },
  crew,
});

const ADA = captain("captain_ada", "Ada", "🧭", "#2F4A3A", 3);
const BO = captain("captain_bo", "Bo", "⚓", "#3A3F5C", 2);
const CLEO = captain("captain_cleo", "Cleo", "🐙", "#5C3A4A", 1);

const harnessChoice = (
  harness: "capy" | "codex" | "cursor" | "devin" | "hoplite",
  name: string,
  place: string | null = null
): AgentChoice => ({
  agent: { _tag: "Harness", connectionId: connection(harness) },
  profile: { name, harness, picture: null, captain: null },
  target: place === null ? null : target(place),
  ...(harness === "capy" ? { modes: ["assign", "start"] } : {}),
});

const threadChoice = (
  choice: AgentChoice,
  id: string,
  title: string,
  state: ChoiceThread["state"]
): AgentChoice => ({
  ...choice,
  modes: ["assign"],
  thread: { id: AgentRunId.make(`arun_${id}`), title, state },
});

const captainChoice = (snapshot: typeof ADA, place: string): AgentChoice => ({
  agent: {
    _tag: "Captain",
    connectionId: connection("capy"),
    captainId: snapshot.id,
  },
  profile: {
    name: snapshot.name,
    harness: "capy",
    picture: null,
    captain: snapshot,
  },
  target: target(place),
  modes: ["assign", "inform", "start"],
});

export const CLAUDE: AgentChoice = {
  agent: {
    _tag: "Identity",
    identityId: AgentIdentityId.make("agid_claude"),
  },
  profile: { name: "Claude", harness: "claude", picture: null, captain: null },
  target: null,
};

const CAPY_WEB = harnessChoice("capy", "Capy", "acme/web");

export const AGENTS = {
  ada: captainChoice(ADA, "acme/web"),
  bo: captainChoice(BO, "acme/api"),
  capyWeb: CAPY_WEB,
  capyApi: harnessChoice("capy", "Capy", "acme/api"),
  adaThread: threadChoice(
    captainChoice(ADA, "acme/web"),
    "ada_login",
    "Fix the login redirect loop",
    "working"
  ),
  capyThread: threadChoice(
    CAPY_WEB,
    "capy_billing",
    "Billing page copy pass",
    "done"
  ),
  claude: CLAUDE,
  codex: harnessChoice("codex", "Codex"),
  cursor: harnessChoice("cursor", "Cursor"),
  devin: harnessChoice("devin", "Devin"),
  hoplite: harnessChoice("hoplite", "Hoplite", "avazal"),
  hopliteApi: harnessChoice("hoplite", "Hoplite", "avazal-api"),
};

export const AGENT_CHOICES: readonly AgentChoice[] = Object.values(AGENTS);

const NOW = DateTime.unsafeNow();

export const fixtureClaim = (
  choice: AgentChoice,
  patch: Partial<AgentClaim>
): AgentClaim => ({
  ...pendingClaim(choice, FIXTURE_VIEWER, NOW),
  ...patch,
});

const pastOf = (claim: AgentClaim): PastClaim => ({
  agent: claim.agent,
  profile: claim.profile,
  since: claim.since,
  endedAt: DateTime.unsafeNow(),
});

const pickedClaim = (
  { thread, ...choice }: AgentChoice,
  held: AgentClaim | null,
  mode: AgentHandoffMode,
  instructions: string | undefined
): AgentClaim => {
  if (
    held !== null &&
    thread === undefined &&
    choiceId(held) === choiceId(choice) &&
    held.mode === mode &&
    held.instructions === instructions
  ) {
    return held;
  }
  const start = mode === "start";
  const startedId = start
    ? AgentRunId.make(`arun_${crypto.randomUUID()}`)
    : null;
  return {
    ...pendingClaim(choice, FIXTURE_VIEWER, DateTime.unsafeNow()),
    ...(thread === undefined ? { mode, instructions } : {}),
    informDelivery: mode === "inform" ? "queued" : undefined,
    runId: thread?.id ?? startedId,
    state: thread?.state ?? (start ? "working" : "pending"),
    history: held === null ? [] : [pastOf(held), ...held.history],
  };
};

const withClaim = (task: Task, fieldId: string, claim: AgentClaim | null) => {
  const { [fieldId]: _ended, ...rest } = task.values;
  return {
    ...task,
    values:
      claim === null
        ? rest
        : { ...rest, [fieldId]: { _tag: "Agent" as const, claim } },
  };
};

export const fixtureAgents = ({ read, write }: SourceStore) => {
  const reply = <T>(value: () => T) => later(value, LATENCY_MS);
  let choices = AGENT_CHOICES;
  const lookup = (itemId: string) => {
    const source = read();
    const field = source.fields.find((entry) => entry.type._tag === "Agent");
    const task = source.tasks.find((entry) => entry.id === itemId);
    if (field === undefined || task === undefined) {
      throw new ApiError("agent", NOT_FOUND, { _tag: "FieldNotFound" });
    }
    return { field, source, task };
  };
  const store = (
    itemId: string,
    next: (held: AgentClaim | null) => AgentClaim | null
  ) => {
    const { field, source, task } = lookup(itemId);
    const saved = withClaim(
      task,
      field.id,
      next(claimOf(task.values[field.id]))
    );
    write({
      ...source,
      tasks: replaceById(source.tasks, task.id, () => saved),
    });
    return saved;
  };
  const methods: AgentMethods = {
    fetchAgentChoices: () => later(() => choices, DIRECTORY_LATENCY_MS),
    pickAgent: (_conversationId, _fileId, itemId, pick) =>
      reply(() => {
        if (pick.agent === "me") {
          throw new ApiError("agent", BAD_REQUEST, { _tag: "FieldReadOnly" });
        }
        const { agent, runId } = pick;
        return store(itemId, (held) => {
          const choice =
            agent === null
              ? undefined
              : choices.find(
                  (entry) =>
                    entry.thread?.id === runId &&
                    sameAgent(entry.agent, agent) &&
                    entry.target?.id === pick.target?.id
                );
          return choice === undefined
            ? null
            : pickedClaim(
                choice,
                held,
                pick.mode ?? "assign",
                pick.instructions
              );
        });
      }),
  };
  return {
    ...methods,
    selfClaim: (itemId: string, claim: "me" | null) =>
      store(itemId, () =>
        claim === null
          ? null
          : fixtureClaim(CLAUDE, {
              heartbeatAt: DateTime.unsafeNow(),
              linkedFrom: "mcp",
              state: "working",
              via: FIXTURE_PRIYA,
            })
      ),
    changeCaptain: (change: CaptainChange) => {
      choices =
        change === "add"
          ? [...AGENT_CHOICES, captainChoice(CLEO, "acme/web")]
          : AGENT_CHOICES;
    },
  };
};
