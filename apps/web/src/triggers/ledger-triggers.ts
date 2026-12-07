import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { AgentPick, RunView } from "@avazal/schema/agents/runs/run";
import type { DescribeReply } from "@avazal/schema/ambient/triggers/describe";
import type {
  Trigger,
  TriggerDraft,
} from "@avazal/schema/ambient/triggers/trigger";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { NEW_GITHUB } from "@avazal/triggers/schema/github-when";
import { nameFrom } from "@avazal/triggers/schema/trigger-text";
import { queryOptions, useQuery } from "@tanstack/react-query";
import type { LedgerTriggerSample } from "@/triggers/ledger-sample";
import { AVAZAL } from "@/triggers/trigger-draft";
import type { TriggersApi } from "@/triggers/triggers-api";
import type {
  TriggerAccess,
  TriggerPlaces,
  TriggersBackend,
} from "@/triggers/triggers-backend";

let store: Promise<LedgerTriggerSample> | undefined;

const sample = () => {
  store ??= import("@/triggers/ledger-sample").then(({ seedLedgerTriggers }) =>
    seedLedgerTriggers()
  );
  return store;
};

const nextId = () => Date.now().toString(36);

const change = async (
  id: TriggerId,
  edit: (trigger: Trigger) => Trigger | null
) => {
  const data = await sample();
  const current = data.triggers.find((trigger) => trigger.id === id);
  if (current === undefined) {
    throw new Error("This trigger was deleted.");
  }
  const next = edit(current);
  data.triggers = data.triggers.flatMap((trigger) => {
    if (trigger.id !== id) {
      return [trigger];
    }
    return next === null ? [] : [next];
  });
  return next ?? current;
};

const fromDraft = (draft: TriggerDraft) => ({
  ...draft,
  routes: draft.routes ?? [],
  sensitivity: draft.sensitivity ?? "standard",
});

const startRun = async (triggerId: TriggerId, cause: RunView["cause"]) => {
  const data = await sample();
  const at = new Date();
  const run: RunView = {
    ...(data.runs[0] as RunView),
    id: AgentRunId.make(`arun_ledger_${nextId()}`),
    title: "Run now",
    state: "working",
    triggerId,
    cause,
    report: undefined,
    createdAt: at,
    updatedAt: at,
  };
  data.runs = [run, ...data.runs];
  return { runId: run.id };
};

const describe = async ({
  current,
  scope = "personal",
  text,
}: Parameters<TriggersApi["describe"]>[0]): Promise<DescribeReply> => {
  const [model] = (await sample()).triggers;
  const starter: TriggerDraft = {
    name: nameFrom(text),
    scope,
    when: model?.when ?? { sources: [NEW_GITHUB], fitsPrompt: false },
    agent: model?.agent ?? AVAZAL,
    prompt: text,
    routes: [{ _tag: "Me" }],
  };
  return {
    _tag: "Drafted",
    draft: { ...(current ?? starter), prompt: text },
    notes: [],
    unsupported: [],
  };
};

const ledgerTriggersApi: TriggersApi = {
  list: async () => (await sample()).triggers,
  create: async (draft) => {
    const data = await sample();
    const created: Trigger = {
      ...fromDraft(draft),
      id: TriggerId.make(`trg_ledger_${nextId()}`),
      ownerId: data.viewer,
      agent: draft.agent,
      enabled: true,
      paused: null,
      lastRunAt: null,
      suggested: false,
    };
    data.triggers = [...data.triggers, created];
    return created;
  },
  update: (id, draft) =>
    change(id, (trigger) => ({ ...trigger, ...fromDraft(draft) })),
  toggle: (id, enabled) => change(id, (trigger) => ({ ...trigger, enabled })),
  reconnect: (id, agent: AgentPick) =>
    change(id, (trigger) => ({
      ...trigger,
      agent: { _tag: "Connected", ...agent },
    })),
  remove: async (id) => {
    await change(id, () => null);
  },
  pastMatches: async () => [],
  notAMatch: async () => undefined,
  matchLevels: async () => ({
    strict: 0,
    standard: 0,
    relaxed: 0,
    unscored: 0,
  }),
  runs: async () => (await sample()).runs,
  skips: async () => (await sample()).skips,
  runNow: (id) => startRun(id, "manual"),
  retry: async (runId) => {
    const data = await sample();
    const failed = data.runs.find(({ id }) => id === runId);
    if (failed?.triggerId === undefined) {
      throw new Error("That run is gone.");
    }
    return startRun(failed.triggerId, "retry");
  },
  undo: async () => undefined,
  describe,
};

const directoryQuery = queryOptions({
  queryKey: ["trigger-directory", "ledger"],
  queryFn: sample,
  staleTime: Number.POSITIVE_INFINITY,
});

const NOTHING: readonly never[] = [];

function useLedgerAccess(): TriggerAccess {
  const { data, isPending } = useQuery(directoryQuery);
  return {
    admin: true,
    credentials: data?.credentials ?? NOTHING,
    loading: isPending,
    ownerOf: (userId) => data?.owners.get(userId) ?? null,
    userId: data?.viewer ?? null,
  };
}

function useLedgerPlaces(): TriggerPlaces {
  const { data } = useQuery(directoryQuery);
  return {
    channels: data?.channels ?? NOTHING,
    lists: NOTHING,
    people: data?.people ?? NOTHING,
  };
}

export const ledgerTriggers: TriggersBackend = {
  api: ledgerTriggersApi,
  key: "ledger",
  paths: { list: "/triggers", trigger: "/triggers/$triggerId" },
  useAccess: useLedgerAccess,
  usePlaces: useLedgerPlaces,
  useRepositories: () => NOTHING,
};
