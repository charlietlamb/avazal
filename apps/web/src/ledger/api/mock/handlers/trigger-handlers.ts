import type {
  Trigger,
  TriggerRun,
  TriggerStatus,
} from "@/ledger/api/contract/trigger";
import { found, type Handlers, nextId } from "@/ledger/api/mock/handler";
import { charlie } from "@/ledger/api/mock/seed/people";
import type { MockStore } from "@/ledger/api/mock/store";

const statusFor = (enabled: boolean, current: TriggerStatus): TriggerStatus => {
  if (!enabled) {
    return "paused";
  }
  return current === "paused" ? "on" : current;
};

const whenFor = (store: MockStore, ids: readonly string[]) =>
  store.triggerEvents.filter((event) => ids.includes(event.id));

const findTrigger = (
  operation: "runs.retry" | "triggers.get" | "triggers.run" | "triggers.update",
  store: MockStore,
  id: string
) =>
  found(
    operation,
    store.triggers.find((trigger) => trigger.id === id),
    id
  );

const recordRun = (
  store: MockStore,
  trigger: Trigger,
  details: Partial<TriggerRun>
): TriggerRun => {
  const at = new Date().toISOString();
  const run: TriggerRun = {
    id: nextId("run"),
    triggerId: trigger.id,
    triggerName: trigger.name,
    eventId: store.events[0]?.id ?? "",
    at,
    status: "succeeded",
    action: "post",
    ...details,
  };
  store.runs = [run, ...store.runs];
  store.triggers = store.triggers.map((current) =>
    current.id === trigger.id
      ? {
          ...current,
          lastFiredAt: at,
          status: statusFor(current.enabled, "on"),
        }
      : current
  );
  return run;
};

export const triggerHandlers = {
  "triggers.list": (store) => ({ items: store.triggers }),
  "triggers.events": (store) => ({ items: store.triggerEvents }),
  "triggers.get": (store, { id }) => findTrigger("triggers.get", store, id),
  "triggers.create": (store, input) => {
    const trigger: Trigger = {
      id: nextId("trg"),
      name: input.name,
      prompt: input.prompt,
      summary: input.prompt,
      model: input.model,
      when: whenFor(store, input.when),
      owner: charlie,
      repository: "avazal/avazal",
      status: "on",
      enabled: true,
      createdAt: new Date().toISOString(),
    };
    store.triggers = [trigger, ...store.triggers];
    return trigger;
  },
  "triggers.update": (store, { id, when, enabled, ...rest }) => {
    const current = findTrigger("triggers.update", store, id);
    const nextEnabled = enabled ?? current.enabled;
    const updated: Trigger = {
      ...current,
      ...rest,
      summary: rest.prompt ?? current.summary,
      enabled: nextEnabled,
      status: statusFor(nextEnabled, current.status),
      when: when === undefined ? current.when : whenFor(store, when),
    };
    store.triggers = store.triggers.map((trigger) =>
      trigger.id === id ? updated : trigger
    );
    return updated;
  },
  "triggers.run": (store, { id }) => {
    const trigger = findTrigger("triggers.run", store, id);
    return recordRun(store, trigger, {
      action: "dm",
      person: trigger.owner,
      object: "Test run",
    });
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
    const retried = recordRun(
      store,
      findTrigger("runs.retry", store, failed.triggerId),
      {
        action: failed.action,
        chain: failed.chain,
        channel: failed.channel,
        object: failed.object,
        person: failed.person,
      }
    );
    store.runs = store.runs.filter((run) => run.id !== id);
    return retried;
  },
} satisfies Partial<Handlers>;
