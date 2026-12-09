import { type ChipNames, routesLabel } from "@/triggers/trigger-compose";
import type { Trigger } from "@/triggers/trigger-model";
import {
  channelsOf,
  ledgerWhenLabel,
  repositoriesOf,
} from "@/triggers/when-labels";

const PROVIDER = {
  GmailReceived: "Gmail",
  Message: "Slack",
  Github: "GitHub",
  Schedule: "Schedule",
};

export function ledgerTriggerLabels(trigger: Trigger, fields: ChipNames) {
  const [source] = trigger.when.sources;
  const destination = trigger.refs?.find(({ kind }) => kind === "channel");
  return {
    action:
      destination === undefined
        ? routesLabel(trigger.routes, fields.routes)
        : `Posts in #${destination.label}`,
    source:
      source === undefined
        ? ""
        : `${PROVIDER[source._tag]} · ${ledgerWhenLabel(trigger.when, fields.when)}`,
  };
}

export function matchesLedgerTrigger(
  trigger: Trigger,
  fields: ChipNames,
  terms: readonly string[]
) {
  const { action, source } = ledgerTriggerLabels(trigger, fields);
  const places = trigger.when.sources.flatMap((when) => {
    switch (when._tag) {
      case "Message":
        return channelsOf(when, fields.when);
      case "Github":
        return repositoriesOf(when.repositories, fields.when);
      default:
        return [];
    }
  });
  const text = [trigger.name, source, action, ...places]
    .join(" ")
    .toLowerCase();
  return terms.every((term) => text.includes(term));
}
