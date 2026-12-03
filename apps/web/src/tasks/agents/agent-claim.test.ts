import { describe, expect, test } from "bun:test";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import {
  EMPTY_VALUE,
  type FieldValue,
  type Task,
  type TaskSource,
} from "@avazal/schema/tasks/tasks";
import { ClaimHeld } from "@avazal/schema/tasks/todo-fields";
import {
  MutationObserver,
  QueryClient,
  QueryObserver,
} from "@tanstack/react-query";
import { DateTime } from "effect";
import {
  AGENTS,
  CLAUDE,
  FIXTURE_VIEWER,
} from "@/components/dev/chat/backends/fixture-agents";
import { ApiError, apiErrorBody } from "@/lib/network/api";
import {
  choiceId,
  claimOf,
  pendingClaim,
  pickOf,
  pickValue,
} from "@/tasks/agents/agent-claim";
import { activeRunOf } from "@/tasks/agents/agent-handoff";
import { taskValueMutation } from "@/tasks/api/tasks-mutations";
import { type TaskSourceKey, tasksKey } from "@/tasks/api/tasks-queries";

const KEY: TaskSourceKey = {
  conversationId: ConversationId.make("chcv_conversation"),
  fileId: ExternalId.make("file"),
  workspaceId: null,
};

const FIELD = "avz:agent";
const NOW = DateTime.unsafeMake(0);

const task: Task = {
  id: ExternalId.make("a"),
  values: {},
  createdAt: null,
  createdBy: null,
  updatedAt: null,
  comments: null,
  position: null,
  viewPositions: {},
};

const SOURCE: TaskSource = {
  ref: {
    _tag: "SlackList",
    conversationId: KEY.conversationId,
    fileId: KEY.fileId,
  },
  title: "List",
  fields: [],
  tasks: [task],
  members: [],
  link: null,
  capabilities: { create: true, comments: "none" },
  views: [],
  defaultView: null,
};

const claimIn = (client: QueryClient) =>
  claimOf(
    client.getQueryData<TaskSource>(tasksKey(KEY))?.tasks[0]?.values[FIELD]
  );

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("manual pick", () => {
  test("records a pending manual claim for the person who picked", () => {
    const value = pickValue(AGENTS.ada, FIXTURE_VIEWER, NOW);
    const claim = claimOf(value);
    expect(claim?.state).toBe("pending");
    expect(claim?.linkedFrom).toBe("manual");
    expect(claim?.runId).toBeNull();
    expect(claim?.via).toEqual(FIXTURE_VIEWER);
    expect(claim?.agent).toEqual(AGENTS.ada.agent);
    expect(claim?.target).toEqual(AGENTS.ada.target);
  });

  test("Automatic is an empty value that sends a null pick", () => {
    expect(pickValue(undefined, FIXTURE_VIEWER, NOW)).toEqual(EMPTY_VALUE);
    expect(pickOf(EMPTY_VALUE)).toEqual({ agent: null, target: null });
  });

  test("sends the agent and project of the claim", () => {
    expect(pickOf(pickValue(AGENTS.ada, null, NOW))).toEqual({
      agent: AGENTS.ada.agent,
      target: AGENTS.ada.target,
    });
  });

  test("one agent in two projects has two choices", () => {
    expect(choiceId(AGENTS.hoplite)).not.toBe(choiceId(AGENTS.hopliteApi));
    expect(choiceId(pendingClaim(AGENTS.hoplite, null, NOW))).toBe(
      choiceId(AGENTS.hoplite)
    );
  });

  test("linking a thread claims its run and sends the run id", () => {
    const thread = AGENTS.adaThread.thread;
    const value = pickValue(AGENTS.adaThread, FIXTURE_VIEWER, NOW, "assign");
    const claim = claimOf(value);
    expect(claim).toMatchObject({ runId: thread?.id, state: "working" });
    expect(claim).not.toHaveProperty("mode");
    expect(claim).not.toHaveProperty("thread");
    expect(activeRunOf(claim)?.id).toBe(thread?.id);
    expect(pickOf(value)).toEqual({
      runId: thread?.id,
      agent: AGENTS.ada.agent,
      target: AGENTS.ada.target,
    });
    expect(choiceId(AGENTS.adaThread)).not.toBe(choiceId(AGENTS.ada));
  });
});

describe("active handoff run", () => {
  const assignment = pendingClaim(AGENTS.ada, FIXTURE_VIEWER, NOW);
  const runId = AgentRunId.make("arun_linked");

  test.each([
    ["pending", "queued"],
    ["working", "working"],
    ["needs_you", "needs_input"],
  ] as const)("maps linked %s to %s", (state, runState) => {
    const claim = { ...assignment, mode: "start", runId, state } as const;
    expect(activeRunOf(claim)).toEqual({ claim, id: runId, state: runState });
  });

  test("does not guess from an assignment, queued Inform, or optimistic Start", () => {
    expect(activeRunOf(null)).toBeNull();
    expect(activeRunOf(assignment)).toBeNull();
    expect(
      activeRunOf({ ...assignment, mode: "inform", informDelivery: "queued" })
    ).toBeNull();
    expect(activeRunOf({ ...assignment, mode: "start" })).toBeNull();
    expect(activeRunOf({ ...assignment, state: "working" })).toBeNull();
  });

  test.each([
    "stale",
    "done",
    "failed",
    "pr_open",
    "merged",
  ] as const)("leaves the handoff editable for a linked %s claim", (state) => {
    expect(activeRunOf({ ...assignment, runId, state })).toBeNull();
  });
});

describe("pick mutation", () => {
  const run = (client: QueryClient, request: Promise<Task>, seen: unknown[]) =>
    new MutationObserver(
      client,
      taskValueMutation(
        client,
        KEY,
        () => request,
        (_id, _title, error) => seen.push(error)
      )
    );

  test("shows the claim at once and keeps it once saved", async () => {
    const client = new QueryClient();
    client.setQueryData(tasksKey(KEY), SOURCE);
    const value: FieldValue = pickValue(CLAUDE, FIXTURE_VIEWER, NOW);
    const saved = { ...task, values: { [FIELD]: value } };
    const mutation = run(client, Promise.resolve(saved), []).mutate({
      itemId: task.id,
      fieldId: FIELD,
      value,
    });
    await settle();
    expect(claimIn(client)?.profile.name).toBe("Claude");
    await mutation;
    expect(claimIn(client)?.profile.name).toBe("Claude");
  });

  test("a failed start refreshes the open pane with the persisted run", async () => {
    const client = new QueryClient();
    const queryKey = tasksKey(KEY);
    client.setQueryData(queryKey, SOURCE);
    const value = pickValue(AGENTS.ada, FIXTURE_VIEWER, NOW, "start");
    const started = {
      ...pendingClaim(AGENTS.ada, FIXTURE_VIEWER, NOW),
      mode: "start",
      state: "failed",
      runId: AgentRunId.make("arun_failed"),
    } as const;
    const refetched = Promise.withResolvers<void>();
    const source = new QueryObserver(client, {
      queryKey,
      queryFn: () => ({
        ...SOURCE,
        tasks: [
          { ...task, values: { [FIELD]: { _tag: "Agent", claim: started } } },
        ],
      }),
      refetchOnMount: false,
    });
    const unsubscribe = source.subscribe(({ fetchStatus, data }) => {
      if (fetchStatus === "idle" && data !== SOURCE) {
        refetched.resolve();
      }
    });
    try {
      const failure = new ApiError("agent", 422, {
        reason: "Capy rejected the run",
      });
      const seen: unknown[] = [];
      await expect(
        run(client, Promise.reject(failure), seen).mutate({
          itemId: task.id,
          fieldId: FIELD,
          value,
        })
      ).rejects.toBe(failure);
      await refetched.promise;
      expect(seen).toEqual([failure]);
      expect(claimIn(client)).toEqual(started);
    } finally {
      unsubscribe();
      client.clear();
    }
  });

  test("rolls back when another agent holds the item and names the holder", async () => {
    const client = new QueryClient();
    client.setQueryData(tasksKey(KEY), SOURCE);
    const seen: unknown[] = [];
    await run(
      client,
      Promise.reject(
        new ApiError("agent", 409, { _tag: "ClaimHeld", holder: "Ada" })
      ),
      seen
    )
      .mutate({
        itemId: task.id,
        fieldId: FIELD,
        value: pickValue(CLAUDE, FIXTURE_VIEWER, NOW),
      })
      .catch(() => undefined);
    expect(claimIn(client)).toBeNull();
    expect(apiErrorBody(ClaimHeld)(seen[0])?.holder).toBe("Ada");
  });
});
