import type { EventWords } from "@avazal/triggers/schema/event-words";
import { ANY, picked, type Selection } from "@avazal/triggers/schema/selection";
import type { ReactNode } from "react";
import { PickList } from "@/components/triggers/when/pick-list";
import { PickSub } from "@/components/triggers/when/pick-sub";
import { catalogSelection } from "@/triggers/ledger-when-catalog";
import { eventsHint } from "@/triggers/when-labels";
import { anyFamily, toggleFamily } from "@/triggers/when-values";

export function FamilyMenu<A extends string>({
  all,
  catalogLabels,
  events,
  icon,
  label,
  onChange,
  selection,
  words,
}: {
  readonly all: string;
  readonly catalogLabels?: ReadonlyMap<string, string>;
  readonly events: readonly A[];
  readonly icon: ReactNode;
  readonly label: string;
  readonly onChange: (selection: Selection<A> | undefined) => void;
  readonly selection: Selection<A> | undefined;
  readonly words: Readonly<Record<A, EventWords>>;
}) {
  const current =
    catalogLabels === undefined
      ? selection
      : catalogSelection(selection, events);
  return (
    <PickSub
      className="w-58"
      hint={eventsHint(selection, words)}
      icon={icon}
      label={label}
    >
      <PickList
        {...(catalogLabels === undefined
          ? { any: { checked: selection?._tag === "Any", label: all } }
          : {})}
        onAny={() => onChange(anyFamily(selection))}
        onToggle={(event) => onChange(toggleFamily(current, event))}
        options={events.map((event) => ({
          id: event,
          label: catalogLabels?.get(event) ?? words[event].label,
        }))}
        picked={picked(current ?? ANY)}
      />
    </PickSub>
  );
}
