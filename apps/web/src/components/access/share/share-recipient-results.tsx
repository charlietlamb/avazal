import type { Grantee } from "@avazal/schema/access/object-ref";
import {
  MENU_ITEM,
  MENU_LABEL,
  MENU_NOTE,
  MENU_SURFACE,
} from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { Fragment } from "react";
import { useShare } from "@/access/share-context";
import { displayName } from "@/access/share-recipients";
import { ShareRecipientTile } from "@/components/access/share/share-recipient-tile";

export const SHARE_RESULTS_ID = "share-recipient-results";

const SECTION: Readonly<Record<Grantee["_tag"], string>> = {
  Conversation: "Channels",
  Person: "People",
  Organization: "Workspace",
};

export const optionId = (key: string) => `share-option-${key}`;

export function ShareRecipientResults() {
  const { actions, state } = useShare();
  return (
    <div
      className={cn(
        MENU_SURFACE,
        "absolute inset-x-0 top-full z-10 mt-1.5 max-h-72 overflow-y-auto"
      )}
      id={SHARE_RESULTS_ID}
      role="listbox"
    >
      {state.options.length === 0 ? (
        <p className={MENU_NOTE}>No people or channels match</p>
      ) : null}
      {state.options.map((option, index) => {
        const { recipient } = option;
        const heading =
          state.options[index - 1]?.recipient.to._tag !== recipient.to._tag;
        const active = option === state.active;
        return (
          <Fragment key={recipient.key}>
            {heading ? (
              <p className={cn(MENU_LABEL, index > 0 && "mt-1")}>
                {SECTION[recipient.to._tag]}
              </p>
            ) : null}
            <button
              aria-disabled={option.granted}
              aria-selected={active}
              className={cn(
                MENU_ITEM,
                "h-8 gap-2.5",
                active && "bg-menu-selected",
                option.granted && "opacity-55"
              )}
              id={optionId(recipient.key)}
              onClick={() => actions.choose(option)}
              onMouseDown={(event) => event.preventDefault()}
              role="option"
              tabIndex={-1}
              type="button"
            >
              <ShareRecipientTile
                image={recipient.image}
                name={recipient.name}
                size={16}
                to={recipient.to}
              />
              <span className="min-w-0 flex-1 truncate text-ink text-label">
                {displayName(recipient.to, recipient.name)}
              </span>
              <span className="shrink-0 text-ink-faint text-xs">
                {option.granted ? "Already has access" : recipient.detail}
              </span>
            </button>
          </Fragment>
        );
      })}
    </div>
  );
}
