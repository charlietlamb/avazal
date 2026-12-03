import { Button } from "@avazal/ui/components/buttons/button";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { cn } from "@avazal/ui/lib/utils";
import { CaretDownIcon, PlusIcon, XIcon } from "@phosphor-icons/react";
import { createElement, useState } from "react";
import { failureReason } from "@/chat/composer/sending/send-failure";
import type { ListDraft } from "@/chat/surfaces/use-surface-command";
import { ChatDialog } from "@/components/chat/chat-dialog";
import { ChatTextField } from "@/components/chat/chat-text-field";
import { useConversationComposer } from "@/components/chat/composer/variants/conversation-composer-context";
import {
  FIELD,
  FIELD_INPUT,
  FIELD_LABEL,
} from "@/components/chat/field-styles";
import { useServiceName } from "@/components/chat/shell/chat-context";
import { fieldTypeIcon } from "@/components/tasks/cells/field-icon";
import { FieldTypeMenu } from "@/components/tasks/menus/field-type-menu";
import {
  draftField,
  type FieldDraft,
  hasOptions,
  LIST_FIELD_TYPES,
  newListField,
  retype,
  starterFields,
} from "@/tasks/fields/list-field-types";

const NAME_MAX = 80;
const FIELDS_MAX = 50;

function FieldRow({
  draft,
  onChange,
  onRemove,
}: {
  readonly draft: FieldDraft;
  readonly onChange: (next: FieldDraft) => void;
  readonly onRemove: () => void;
}) {
  return (
    <li className="flex flex-col gap-1.5" data-design="new-list-field">
      <div className="flex items-center gap-1.5">
        <FieldTypeMenu
          iconOf={fieldTypeIcon}
          onPick={(type) => onChange(retype(draft, type))}
          trigger={
            <Button
              aria-label={`${draft.name} type: ${draft.type.label}`}
              className="w-36 justify-start px-2"
              size="compact-lg"
              type="button"
              variant="soft"
            >
              {createElement(fieldTypeIcon(draft.type), {
                "aria-hidden": true,
                className: "size-3.5 text-icon",
              })}
              <span className="min-w-0 flex-1 truncate text-left">
                {draft.type.label}
              </span>
              <CaretDownIcon aria-hidden className="size-3 text-ink-subtle" />
            </Button>
          }
          types={LIST_FIELD_TYPES}
        />
        <div className={cn(FIELD, "flex h-7.5 flex-1 items-center px-2.5")}>
          <input
            aria-label="Field name"
            className={FIELD_INPUT}
            maxLength={NAME_MAX}
            onChange={(event) =>
              onChange({ ...draft, name: event.currentTarget.value })
            }
            value={draft.name}
          />
        </div>
        <IconButton
          aria-label={`Remove ${draft.name || "field"}`}
          onClick={onRemove}
          type="button"
          variant="quiet"
        >
          <XIcon />
        </IconButton>
      </div>
      {hasOptions(draft.type) ? (
        <div
          className={cn(FIELD, "mr-7.5 ml-37.5 flex h-7.5 items-center px-2.5")}
        >
          <input
            aria-label={`${draft.name} options`}
            className={FIELD_INPUT}
            onChange={(event) =>
              onChange({ ...draft, options: event.currentTarget.value })
            }
            placeholder="Options, separated by commas"
            value={draft.options}
          />
        </div>
      ) : null}
    </li>
  );
}

function NewListDialog({ draft }: { readonly draft: ListDraft }) {
  const service = useServiceName();
  const [editedTitle, setTitle] = useState<string | null>(null);
  const title = editedTitle ?? draft.title;
  const [fields, setFields] = useState(starterFields);
  const submit = () => {
    if (title.trim() !== "" && !draft.pending) {
      draft.create(title.trim(), fields.map(newListField));
    }
  };
  return (
    <ChatDialog
      description="Its fields are set now, so pick everything it needs. It opens as a tab in this channel."
      onClose={draft.cancel}
      open
      pending={draft.pending}
      title="New list"
      width="details"
    >
      <form
        className="contents"
        data-design="new-list-dialog"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <ChatTextField
          autoFocus
          boxClassName="h-8 px-2.5"
          id="new-list-name"
          label="Name"
          maxLength={NAME_MAX}
          onValue={setTitle}
          placeholder="e.g. Launch tracker"
          value={title}
        />
        <div className="flex flex-col gap-1.5">
          <span className={FIELD_LABEL}>Fields</span>
          <ul className="flex max-h-80 flex-col gap-1.5 overflow-y-auto">
            {fields.map((field) => (
              <FieldRow
                draft={field}
                key={field.key}
                onChange={(next) =>
                  setFields((all) =>
                    all.map((each) => (each.key === next.key ? next : each))
                  )
                }
                onRemove={() =>
                  setFields((all) =>
                    all.filter((each) => each.key !== field.key)
                  )
                }
              />
            ))}
          </ul>
          {fields.length < FIELDS_MAX ? (
            <FieldTypeMenu
              iconOf={fieldTypeIcon}
              onPick={(type) => setFields((all) => [...all, draftField(type)])}
              trigger={
                <Button
                  className="self-start px-2"
                  size="compact-lg"
                  type="button"
                  variant="quiet"
                >
                  <PlusIcon aria-hidden className="size-3.5" />
                  Add field
                </Button>
              }
              types={LIST_FIELD_TYPES}
            />
          ) : null}
        </div>
        {draft.error === null ? null : (
          <DialogFrame.Failure
            reason={failureReason(draft.error, service)}
            title="Couldn't create the list"
          />
        )}
        <DialogFooter
          disabled={title.trim() === ""}
          label="Create list"
          onCancel={draft.cancel}
          onConfirm={submit}
          pending={draft.pending}
          pendingLabel="Creating…"
        >
          {`${fields.length + 1} fields, including Name`}
        </DialogFooter>
      </form>
    </ChatDialog>
  );
}

export function ComposerNewList() {
  const { list } = useConversationComposer().state;
  return list === null ? null : <NewListDialog draft={list} />;
}
