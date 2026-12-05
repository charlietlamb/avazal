import type { EventView } from "@/ledger/api/contract/event";
import { capitalize } from "@/ledger/lib/capitalize";

export interface EventField {
  readonly label: string;
  readonly style: "text" | "mono" | "chip" | "flow";
  readonly values: readonly string[];
}

const data = (event: EventView, key: string) =>
  event.data?.[key] === undefined ? undefined : String(event.data[key]);

const field = (
  label: string,
  style: EventField["style"],
  ...values: (string | undefined)[]
): EventField | undefined =>
  values.every((value) => value !== undefined)
    ? { label, style, values: values as string[] }
    : undefined;

const refField = (event: EventView) => {
  const ref = event.refs[0];
  return ref
    ? field(capitalize(ref.rel), "chip", ref.to.split(":").at(-1))
    : undefined;
};

const BUILDERS: readonly ((event: EventView) => EventField | undefined)[] = [
  (event) => field("Repository", "text", data(event, "repository")),
  (event) => field("Branch", "flow", data(event, "head"), data(event, "base")),
  refField,
  (event) => field("Commit", "mono", data(event, "commit")),
  (event) => field("Project", "text", data(event, "project")),
  (event) => field("Target", "text", data(event, "target")),
  (event) => field("Channel", "text", data(event, "channel")),
  (event) => field("State", "text", data(event, "state")),
];

export const eventFields = (event: EventView): EventField[] =>
  BUILDERS.map((build) => build(event)).filter(
    (item): item is EventField => item !== undefined
  );
