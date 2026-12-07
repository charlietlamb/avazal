import { cn } from "@avazal/ui/lib/utils";
import { Combobox } from "@base-ui/react/combobox";
import { useSuspenseQuery } from "@tanstack/react-query";
import type { Person } from "@/ledger/api/contract/person";
import {
  BUTTON_BASE,
  BUTTON_VARIANT,
} from "@/ledger/components/controls/button-styles";
import { searchGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { MENU_PANEL, MENU_ROW } from "@/ledger/components/menu/menu-row";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { usePossibleMatches } from "@/ledger/features/people/possible-matches";
import { suggestedFirst } from "@/ledger/features/people/suggested-matches";
import { useMergePeople } from "@/ledger/features/people/use-merge-people";
import { peopleOptions } from "@/ledger/queries/people-queries";

export function SamePersonPicker({ person }: { readonly person: Person }) {
  const { data } = useSuspenseQuery(peopleOptions());
  const merge = useMergePeople(person);
  const others = suggestedFirst(
    person,
    data.items.filter(
      (other) => other.id !== person.id && !(person.member && other.member)
    ),
    usePossibleMatches(data.items)
  );
  return (
    <Combobox.Root<Person>
      autoHighlight
      items={others}
      itemToStringLabel={(other) => other.name}
      itemToStringValue={(other) => other.id}
      onValueChange={(other) => {
        if (other) {
          const [from, into] = person.member
            ? [other, person]
            : [person, other];
          merge.mutate({ from: from.id, into: into.id });
        }
      }}
      value={null}
    >
      <Combobox.Trigger
        aria-busy={merge.isPending}
        aria-label="Same person as…"
        className={cn(BUTTON_BASE, BUTTON_VARIANT.outline, "ml-auto grid")}
        disabled={merge.isPending}
      >
        <span
          aria-hidden={merge.isPending}
          className={cn(
            "col-start-1 row-start-1",
            merge.isPending && "invisible"
          )}
        >
          Same person as…
        </span>
        {merge.isPending && (
          <span className="col-start-1 row-start-1">Linking…</span>
        )}
      </Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner align="end" sideOffset={6}>
          <Combobox.Popup
            className={cn("flex w-70 flex-col bg-menu p-1", MENU_PANEL)}
          >
            <div className="flex h-8.5 shrink-0 items-center gap-2 px-2">
              <Icon className="text-icon" glyph={searchGlyph} size={13} />
              <Combobox.Input
                aria-label="Find a person"
                className="min-w-0 grow bg-transparent text-ink text-label/4.5 outline-none placeholder:text-ink-faint"
                placeholder="Find a person"
              />
            </div>
            <Combobox.Empty className="px-2 py-1.5 text-ink-faint text-label/4.5 empty:hidden">
              No one by that name
            </Combobox.Empty>
            <Combobox.List className="max-h-72 overflow-y-auto">
              {(other: Person) => (
                <Combobox.Item
                  className={cn(MENU_ROW, "gap-2.5")}
                  key={other.id}
                  value={other}
                >
                  <PersonAvatar person={other} size={18} />
                  <span className="truncate">{other.name}</span>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
