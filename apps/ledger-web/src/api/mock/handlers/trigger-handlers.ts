import type { Trigger, TriggerStatus } from "@/api/contract/trigger";
import { found, type Handlers, nextId } from "@/api/mock/handler";
import { charlie } from "@/api/mock/seed/people";
import type { MockStore } from "@/api/mock/store";

const statusFor = (enabled: boolean, current: TriggerStatus): TriggerStatus => {
  if (!enabled) {
    return "paused";
  }
  return current === "paused" ? "on" : current;
};

const whenFor = (store: MockStore, ids: readonly string[]) =>
  store.triggerEvents.filter((event) => ids.includes(event.id));

export const triggerHandlers = {
  "triggers.list": (store) => ({ items: store.triggers }),
  "triggers.events": (store) => ({ items: store.triggerEvents }),
  "triggers.get": (store, { id }) =>
    found(
      "triggers.get",
      store.triggers.find((trigger) => trigger.id === id),
      id
    ),
  "triggers.create": (store, input) => {
    const trigger: Trigger = {
      id: nextId("trg"),
      name: input.name,
      prompt: input.prompt,
      summary: input.prompt,
      model: input.model,
      when: whenFor(store, input.when),
      owner: charlie,
      status: "on",
      enabled: true,
      createdAt: new Date().toISOString(),
    };
    store.triggers = [trigger, ...store.triggers];
    return trigger;
  },
  "triggers.update": (store, { id, when, enabled, ...rest }) => {
    const current = found(
      "triggers.update",
      store.triggers.find((trigger) => trigger.id === id),
      id
    );
    const nextEnabled = enabled ?? current.enabled;
    const updated: Trigger = {
      ...current,
      ...rest,
      enabled: nextEnabled,
      status: statusFor(nextEnabled, current.status),
      when: when === undefined ? current.when : whenFor(store, when),
    };
    store.triggers = store.triggers.map((trigger) =>
      trigger.id === id ? updated : trigger
    );
    return updated;
  },
  "runs.list": (store, { triggerId }) => ({
    items: store.runs.filter(
      (run) => triggerId === undefined || run.triggerId === triggerId
    ),
  }),
} satisfies Partial<Handlers>;
