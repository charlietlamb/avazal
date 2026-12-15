import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { FIELD_SURFACE } from "@avazal/ui/lib/field";
import { cn } from "@avazal/ui/lib/utils";
import { XIcon } from "@phosphor-icons/react";
import { useShare } from "@/access/share-context";
import { displayName } from "@/access/share-recipients";
import {
  optionId,
  SHARE_RESULTS_ID,
  ShareRecipientResults,
} from "@/components/access/share/share-recipient-results";
import { ShareRecipientTile } from "@/components/access/share/share-recipient-tile";
import { FIELD_INPUT } from "@/components/chat/field-styles";

export function ShareRecipientField() {
  const { actions, meta, state } = useShare();
  const { recipient } = state;
  const open = state.query.trim() !== "";
  return (
    <div className="relative min-w-0 flex-1">
      <div
        className={cn(
          FIELD_SURFACE,
          "flex min-h-9 items-center gap-1.5 py-1.5 pr-2.5 pl-1.5"
        )}
      >
        {recipient === null ? null : (
          <span className="flex h-6 min-w-0 shrink-0 items-center gap-1 rounded-tile bg-selected pr-0.5 pl-1">
            <ShareRecipientTile
              image={recipient.image}
              name={recipient.name}
              size={16}
              to={recipient.to}
            />
            <span className="min-w-0 truncate font-medium text-ink text-label leading-4">
              {displayName(recipient.to, recipient.name)}
            </span>
            <IconButton
              aria-label={`Remove ${displayName(recipient.to, recipient.name)}`}
              className="hover:bg-transparent"
              disabled={meta.share.isPending}
              onClick={() => meta.form.setFieldValue("recipient", null)}
              size="xs"
              type="button"
            >
              <XIcon className="size-3" />
            </IconButton>
          </span>
        )}
        <input
          aria-activedescendant={
            open && state.active !== undefined
              ? optionId(state.active.recipient.key)
              : undefined
          }
          aria-autocomplete="list"
          aria-controls={SHARE_RESULTS_ID}
          aria-expanded={open}
          aria-label="Add people, channels or your workspace"
          autoFocus
          className={cn(FIELD_INPUT, "h-6 px-1")}
          disabled={meta.share.isPending}
          onChange={(event) => actions.setQuery(event.target.value)}
          onKeyDown={actions.onKeyDown}
          placeholder={recipient === null ? "Add people or a channel" : ""}
          role="combobox"
          value={state.query}
        />
      </div>
      {open ? <ShareRecipientResults /> : null}
    </div>
  );
}
