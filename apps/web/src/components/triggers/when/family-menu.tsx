import type { EventWords } from "@avazal/schema/ambient/triggers/event-words";
import {
  picked,
  type Selection,
} from "@avazal/schema/ambient/triggers/selection";
import type { ReactNode } from "react";
import { PickList } from "@/components/triggers/when/pick-list";
import { PickSub } from "@/components/triggers/when/pick-sub";
import { eventsHint } from "@/triggers/when-labels";
import { anyFamily, toggleFamily } from "@/triggers/when-values";

export function FamilyMenu<A extends string>({
  all,
  events,
  icon,
  label,
  onChange,
  selection,
  words,
}: {
  readonly all: string;
  readonly events: readonly A[];
  readonly icon: ReactNode;
  readonly label: string;
  readonly onChange: (selection: Selection<A> | undefined) => void;
  readonly selection: Selection<A> | undefined;
  readonly words: Readonly<Record<A, EventWords>>;
}) {
  return (
    <PickSub
      className="w-58"
      hint={eventsHint(selection, words)}
      icon={icon}
      label={label}
    >
      <PickList
        any={{ checked: selection?._tag === "Any", label: all }}
        onAny={() => onChange(anyFamily(selection))}
        onToggle={(event) => onChange(toggleFamily(selection, event))}
        options={events.map((event) => ({
          id: event,
          label: words[event].label,
        }))}
        picked={selection === undefined ? [] : picked(selection)}
      />
    </PickSub>
  );
}
