import { MENU_ITEM, MENU_SURFACE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { ContactAvatar } from "@/contacts/contact-avatar";
import type { Address } from "@/mail/compose/recipients/addresses";

export const suggestionId = (listId: string, index: number) =>
  `${listId}-${index}`;

export function RecipientSuggestions({
  active,
  id,
  onChoose,
  suggestions,
}: {
  readonly active: number | null;
  readonly id: string;
  readonly onChoose: (index: number) => void;
  readonly suggestions: readonly Address[];
}) {
  return (
    <div
      className={cn(MENU_SURFACE, "absolute top-full left-0 z-50 mt-1 w-80")}
      id={id}
      role="listbox"
    >
      {suggestions.map((contact, index) => (
        <div
          aria-selected={index === active}
          className={cn(MENU_ITEM, "h-10")}
          data-highlighted={index === active ? "" : undefined}
          id={suggestionId(id, index)}
          key={suggestionId(id, index)}
          onMouseDown={(event) => {
            event.preventDefault();
            onChoose(index);
          }}
          role="option"
          tabIndex={-1}
        >
          <ContactAvatar email={contact.email} name={contact.name} />
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-foreground">{contact.name}</span>
            <span className="truncate text-ink-faint text-xs leading-4">
              {contact.email}
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}
