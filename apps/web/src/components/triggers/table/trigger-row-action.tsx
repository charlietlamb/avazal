import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { TriggerReconnect } from "@/components/triggers/table/trigger-reconnect";
import { TriggerTurnOn } from "@/components/triggers/table/trigger-turn-on";
import { isSuggested, pauseOf } from "@/triggers/trigger-list";
import type { TriggerMeta } from "@/triggers/use-trigger-meta";

export const rowActionOf = (meta: TriggerMeta, trigger: Trigger) => {
  if (!meta.canEdit(trigger)) {
    return null;
  }
  if (pauseOf(trigger)?.reason === "key_broken") {
    return <TriggerReconnect meta={meta} trigger={trigger} />;
  }
  return isSuggested(trigger) ? <TriggerTurnOn trigger={trigger} /> : null;
};
