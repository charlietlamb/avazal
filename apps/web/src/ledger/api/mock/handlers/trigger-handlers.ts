import type { DashboardOperations } from "@/ledger/api/contract/server-operations";
import { LedgerError } from "@/ledger/api/ledger-error";
import { found, type HandlersOf } from "@/ledger/api/mock/handler";
import { hashedId } from "@/ledger/api/mock/seed/triggers";
import type { MockStore } from "@/ledger/api/mock/store";

type TriggerHandlers = Pick<
  HandlersOf<DashboardOperations>,
  | "runs.list"
  | "runs.retry"
  | "triggers.create"
  | "triggers.delete"
  | "triggers.get"
  | "triggers.list"
  | "triggers.update"
>;

const triggerOf = (store: MockStore, id: string) =>
  found(
    "triggers.get",
    store.triggers.find((trigger) => trigger.id === id),
    id
  );

const RETRYABLE = new Set(["not_sent", "unknown"]);

export const triggerHandlers: TriggerHandlers = {
  "triggers.list": (store) => ({ items: store.triggers }),
  "triggers.get": (store, { id }) => triggerOf(store, id),
  "triggers.create": (store, draft) => {
    const now = new Date().toISOString();
    const created = {
      ...draft,
      id: hashedId("trg"),
      ownerId: store.viewer.person.id,
      enabled: true,
      enabledAt: now,
      lastRunAt: null,
      createdAt: now,
    };
    store.triggers = [...store.triggers, created];
    return created;
  },
  "triggers.update": (store, { draft, enabled, id }) => {
    const current = triggerOf(store, id);
    const next = {
      ...current,
      ...draft,
      ...(enabled === undefined ? {} : { enabled }),
    };
    store.triggers = store.triggers.map((trigger) =>
      trigger.id === id ? next : trigger
    );
    return next;
  },
  "triggers.delete": (store, { id }) => {
    triggerOf(store, id);
    store.triggers = store.triggers.filter((trigger) => trigger.id !== id);
    store.runs = store.runs.filter(({ triggerId }) => triggerId !== id);
    return { id };
  },
  "runs.list": (store, { triggerId }) => ({
    items: store.runs.filter(
      (run) => triggerId === undefined || run.triggerId === triggerId
    ),
  }),
  "runs.retry": (store, { id }) => {
    const failed = found(
      "runs.retry",
      store.runs.find((run) => run.id === id),
      id
    );
    if (!RETRYABLE.has(failed.status)) {
      throw new LedgerError("runs.retry", 409, {
        _tag: "RunNotRetryable",
        id,
        hint: "Only runs that weren't sent can be retried.",
      });
    }
    const retried = {
      ...failed,
      status: "sent" as const,
      reason: null,
      settledAt: new Date().toISOString(),
    };
    store.runs = store.runs.map((run) => (run.id === id ? retried : run));
    return retried;
  },
};
