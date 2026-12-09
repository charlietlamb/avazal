import {
  pickOf,
  type TriggerAgent,
  type TriggerScope,
} from "@avazal/schema/ambient/triggers/trigger";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { scheduleZone } from "@/triggers/schedule-zone";
import { shownAgent } from "@/triggers/shown-agent";
import { triggerFields } from "@/triggers/trigger-fields";
import type { Trigger } from "@/triggers/trigger-model";
import { routeNames } from "@/triggers/trigger-routes";
import { useTriggersBackend } from "@/triggers/triggers-backend";

export function useTriggerMeta() {
  const { admin, credentials, loading, ownerOf, userId } =
    useTriggersBackend().useAccess();
  const harnessOf = (agent: TriggerAgent | null) =>
    credentials.find(({ id }) => id === pickOf(agent)?.connectionId)?.harness ??
    null;
  return {
    admin,
    canEdit: ({ ownerId, scope }: Pick<Trigger, "ownerId" | "scope">) =>
      scope === "team" ? admin : ownerId === userId,
    credentials,
    harnessOf,
    shownOf: (agent: TriggerAgent | null) => shownAgent(agent, harnessOf),
    ownerOf,
    loading,
    zoneOf: (ownerId: string | null) =>
      scheduleZone(ownerId, userId, browserTimeZone()),
  };
}

export type TriggerMeta = ReturnType<typeof useTriggerMeta>;

export function useTriggerFields(scope: TriggerScope) {
  const { channels, lists, people } = useTriggersBackend().usePlaces(scope);
  const fields = triggerFields({ channels, lists, people, scope });
  return {
    channels,
    lists,
    people,
    fields,
    byId: new Map(fields.map((field) => [field.id, field])),
    names: routeNames(channels, lists, scope),
  };
}
