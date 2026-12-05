import { Button } from "@avazal/ui/components/buttons/button";
import { Input } from "@avazal/ui/components/inputs/input";
import { Switch } from "@avazal/ui/components/inputs/switch";
import { Kbd } from "@avazal/ui/components/kbd";
import { PopoverContent } from "@avazal/ui/components/overlays/popover";
import { useStore } from "@tanstack/react-form";
import { useId, useRef } from "react";
import {
  ChoiceFieldIcon,
  choiceIcon,
} from "@/components/tasks/cells/field-icon";
import { DisabledHint } from "@/components/tasks/fields/disabled-hint";
import {
  PICK_ROW,
  ROW,
  RowText,
} from "@/components/tasks/fields/field-form-row";
import { ShowInMenu } from "@/components/tasks/fields/show-in-menu";
import { useChoiceUnavailable } from "@/components/tasks/fields/use-choice-unavailable";
import { useFieldForm } from "@/components/tasks/fields/use-field-form";
import { FieldTypeMenu } from "@/components/tasks/menus/field-type-menu";
import {
  type FieldFormTarget,
  TODO_FIELD_CHOICES,
} from "@/tasks/fields/todo-fields";

const submitLabel = (editing: boolean, failed: boolean) => {
  if (editing) {
    return "Save";
  }
  return failed ? "Try again" : "Add field";
};

export function FieldFormBody({
  target,
}: {
  readonly target: FieldFormTarget;
}) {
  const { close, editing, form, retype, showsViews, status, sync } =
    useFieldForm(target);
  const unavailable = useChoiceUnavailable();
  const {
    choice,
    name,
    showIn,
    sync: syncing,
  } = useStore(form.store, (state) => state.values);
  const nameId = useId();
  const input = useRef<HTMLInputElement>(null);
  return (
    <PopoverContent
      align="start"
      anchor={target.anchor}
      className="w-85 overflow-clip p-0"
      data-design="field-form"
      initialFocus={input}
      side="bottom"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit().catch(() => undefined);
        }}
      >
        <div className="px-2.5 pt-2.5 pb-1.5">
          <label
            className="inset-ring inset-ring-border flex h-8 items-center gap-2 rounded-md bg-alpha-4 px-2.5 focus-within:inset-ring-line-strong"
            htmlFor={nameId}
          >
            <ChoiceFieldIcon
              className="size-3.5 shrink-0 text-ink-faint"
              kind={choice.kind}
            />
            <Input
              aria-label="Field name"
              id={nameId}
              maxLength={80}
              onChange={(event) =>
                form.setFieldValue("name", event.target.value)
              }
              onFocus={
                target._tag === "Edit" && target.rename
                  ? (event) => event.currentTarget.select()
                  : undefined
              }
              placeholder={choice.label}
              ref={input}
              value={name}
              variant="inline"
            />
          </label>
        </div>
        <div className="flex flex-col px-1.5 pb-1.5">
          {retype === null ? (
            <FieldTypeMenu
              iconOf={choiceIcon}
              onPick={(picked) => form.setFieldValue("choice", picked)}
              trigger={
                <button
                  className={PICK_ROW}
                  data-design="field-type"
                  type="button"
                >
                  <RowText caret label="Type" value={choice.label} />
                </button>
              }
              types={TODO_FIELD_CHOICES}
              unavailable={unavailable}
            />
          ) : (
            <DisabledHint className="w-full" reason={retype}>
              <div className={ROW} data-design="field-type">
                <RowText label="Type" muted value={choice.label} />
              </div>
            </DisabledHint>
          )}
          {showsViews ? (
            <ShowInMenu
              onChange={(next) => form.setFieldValue("showIn", next)}
              showIn={showIn}
            />
          ) : null}
          <DisabledHint className="w-full" reason={sync.reason}>
            <div className={ROW} data-design="field-sync">
              <RowText
                dim={sync.reason !== null && !sync.checked}
                label="Sync to Slack"
                muted={sync.reason !== null}
                value={
                  syncing && sync.reason === null ? "In Slack" : sync.value
                }
              />
              <Switch
                aria-label="Sync to Slack"
                checked={sync.checked || (syncing && sync.reason === null)}
                className="ml-auto"
                disabled={sync.reason !== null}
                onCheckedChange={(checked) =>
                  form.setFieldValue("sync", checked)
                }
                size="sm"
              />
            </div>
          </DisabledHint>
        </div>
        <footer className="flex h-12 items-center justify-end gap-1.5 border-border-subtle border-t px-2.5">
          {status === "failed" ? (
            <span
              className="mr-auto min-w-0 truncate pl-1.5 text-destructive text-xs"
              role="alert"
            >
              Couldn't add {name.trim() || choice.label}
            </span>
          ) : null}
          <Button onClick={close} size="mail" type="button" variant="quiet">
            Cancel
          </Button>
          <Button
            className="gap-1.5 pr-1.5"
            disabled={status === "pending"}
            size="mail"
            type="submit"
            variant="brand"
          >
            {submitLabel(editing, status === "failed")}
            <Kbd aria-hidden variant="brand-tile">
              ↵
            </Kbd>
          </Button>
        </footer>
      </form>
    </PopoverContent>
  );
}
