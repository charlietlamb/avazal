import type { ShowIn } from "@avazal/schema/tasks/todo-fields";
import { Button } from "@avazal/ui/components/buttons/button";
import { CHOICE_CONTROL } from "@avazal/ui/components/inputs/checkbox";
import { Switch } from "@avazal/ui/components/inputs/switch";
import { Kbd } from "@avazal/ui/components/kbd";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import {
  Popover,
  PopoverContent,
} from "@avazal/ui/components/overlays/popover";
import { SectionCaretGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { cn } from "@avazal/ui/lib/utils";
import { CheckIcon } from "@phosphor-icons/react";
import { type FormEvent, type ReactNode, useRef, useState } from "react";
import { choiceIcon } from "@/components/tasks/fields/add-field-menu";
import { DisabledHint } from "@/components/tasks/fields/disabled-hint";
import { FieldTypeMenu } from "@/components/tasks/menus/field-type-menu";
import { useTasks } from "@/components/tasks/tasks-context";
import { desktop } from "@/lib/desktop/desktop";
import {
  choiceOf,
  choiceUnavailable,
  editOf,
  type FieldEdit,
  newTodoField,
  retypeBlocked,
  showInLabel,
  showInOf,
  showsIn,
  showTabs,
  slackSyncUnavailable,
  TODO_FIELD_CHOICES,
  toggleShowIn,
} from "@/tasks/fields/todo-fields";

type FormTarget = Exclude<FieldEdit, { readonly _tag: "Delete" }>;

const ROW =
  "flex h-8 w-full shrink-0 items-center rounded-md px-2 text-left text-label leading-4.5 outline-none";
const PICK_ROW = `${ROW} hover:bg-alpha-4 focus-visible:bg-alpha-4 data-popup-open:bg-alpha-4`;

function RowText({
  dim = false,
  label,
  muted = false,
  value,
}: {
  readonly dim?: boolean;
  readonly label: string;
  readonly muted?: boolean;
  readonly value: string;
}) {
  return (
    <>
      <span
        className={cn(
          "w-26 shrink-0",
          dim ? "text-ink-subtle" : "text-ink-faint"
        )}
      >
        {label}
      </span>
      <span
        className={cn(
          "min-w-0 truncate",
          muted ? "text-ink-subtle" : "text-ink-secondary"
        )}
      >
        {value}
      </span>
    </>
  );
}

const submitLabel = (editing: boolean, failed: boolean) => {
  if (editing) {
    return "Save";
  }
  return failed ? "Try again" : "Add field";
};

function Caret() {
  return <SectionCaretGlyph className="ml-auto shrink-0 text-ink-subtle" />;
}

function Box({ on }: { readonly on: boolean }) {
  return (
    <span
      className={cn(CHOICE_CONTROL, "rounded-tile")}
      data-checked={on ? "" : undefined}
    >
      {on ? <CheckIcon className="size-2.5 text-panel" weight="bold" /> : null}
    </span>
  );
}

function ShowInMenu({
  onChange,
  showIn,
  trigger,
}: {
  readonly onChange: (showIn: ShowIn) => void;
  readonly showIn: ShowIn;
  readonly trigger: ReactNode;
}) {
  const { tab, tabs } = useTasks("tab", "tabs");
  const views = showTabs(tabs);
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className={PICK_ROW} data-design="field-show-in">
        {trigger}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-60"
        data-design="field-show-in-menu"
      >
        <DropdownMenuItem closeOnClick={false} onClick={() => onChange("all")}>
          <Box on={showIn === "all"} />
          All views
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {views.map((view) => (
          <DropdownMenuItem
            closeOnClick={false}
            key={view.id}
            onClick={() => onChange(toggleShowIn(showIn, view.id, views))}
          >
            <Box on={showsIn(showIn, view.id)} />
            <span className="truncate">{view.label}</span>
            {view.id === tab.id ? (
              <span className="ml-auto text-ink-subtle text-xs">This view</span>
            ) : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function FieldFormBody({ target }: { readonly target: FormTarget }) {
  const { addField, saveField, setFieldEdit, source, tabs } = useTasks(
    "addField",
    "saveField",
    "setFieldEdit",
    "source",
    "tabs"
  );
  const views = showTabs(tabs);
  const field = target._tag === "Edit" ? target.field : null;
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(field?.name ?? "");
  const [choice, setChoice] = useState(
    target._tag === "Edit" ? choiceOf(target.field.type) : target.choice
  );
  const [showIn, setShowIn] = useState<ShowIn>(
    field === null ? "all" : showInOf(field.visibility, views)
  );
  const [state, setState] = useState<"idle" | "pending" | "failed">("idle");
  const close = () => setFieldEdit(null);
  const label = name.trim() || choice.label;
  const retype = field === null ? null : retypeBlocked(source, field);
  const sync = slackSyncUnavailable(choice.kind, desktop !== null);
  const Icon = choiceIcon(choice);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (field !== null) {
      saveField({ field, ...editOf(field, { choice, name, showIn }, views) });
      close();
      return;
    }
    setState("pending");
    addField(newTodoField(name, choice, showIn)).then(close, () =>
      setState("failed")
    );
  };
  return (
    <PopoverContent
      align="start"
      anchor={target.anchor}
      className="w-85 overflow-clip p-0"
      data-design="field-form"
      initialFocus={input}
      side="bottom"
    >
      <form onSubmit={submit}>
        <div className="px-2.5 pt-2.5 pb-1.5">
          <label className="inset-ring inset-ring-border flex h-8 items-center gap-2 rounded-md bg-alpha-4 px-2.5 focus-within:inset-ring-line-strong">
            <Icon aria-hidden className="size-3.5 shrink-0 text-ink-faint" />
            <input
              aria-label="Field name"
              className="min-w-0 flex-1 bg-transparent text-ink text-label outline-none placeholder:text-ink-subtle"
              maxLength={80}
              onChange={(event) => setName(event.target.value)}
              onFocus={
                target._tag === "Edit" && target.rename
                  ? (event) => event.currentTarget.select()
                  : undefined
              }
              placeholder={choice.label}
              ref={input}
              value={name}
            />
          </label>
        </div>
        <div className="flex flex-col px-1.5 pb-1.5">
          {retype === null ? (
            <FieldTypeMenu
              iconOf={choiceIcon}
              onPick={setChoice}
              trigger={
                <button
                  className={PICK_ROW}
                  data-design="field-type"
                  type="button"
                >
                  <RowText label="Type" value={choice.label} />
                  <Caret />
                </button>
              }
              types={TODO_FIELD_CHOICES}
              unavailable={choiceUnavailable}
            />
          ) : (
            <DisabledHint className="w-full" reason={retype}>
              <div className={ROW} data-design="field-type">
                <RowText label="Type" muted value={choice.label} />
              </div>
            </DisabledHint>
          )}
          <ShowInMenu
            onChange={setShowIn}
            showIn={showIn}
            trigger={
              <>
                <RowText label="Show in" value={showInLabel(showIn, views)} />
                <Caret />
              </>
            }
          />
          <DisabledHint className="w-full" reason={sync.reason}>
            <div className={ROW} data-design="field-sync">
              <RowText
                dim={desktop === null}
                label="Sync to Slack"
                muted
                value={sync.value}
              />
              <Switch
                aria-label="Sync to Slack"
                checked={false}
                className="ml-auto"
                disabled
                size="sm"
              />
            </div>
          </DisabledHint>
        </div>
        <footer className="flex h-12 items-center justify-end gap-1.5 border-border-subtle border-t px-2.5">
          {state === "failed" ? (
            <span
              className="mr-auto min-w-0 truncate pl-1.5 text-destructive text-xs"
              role="alert"
            >
              Couldn't add {label}
            </span>
          ) : null}
          <Button onClick={close} size="mail" type="button" variant="quiet">
            Cancel
          </Button>
          <Button
            className="gap-1.5 pr-1.5"
            disabled={state === "pending"}
            size="mail"
            type="submit"
            variant="brand"
          >
            {submitLabel(field !== null, state === "failed")}
            <Kbd aria-hidden variant="brand-tile">
              ↵
            </Kbd>
          </Button>
        </footer>
      </form>
    </PopoverContent>
  );
}

export function FieldForm() {
  const { fieldEdit, setFieldEdit } = useTasks("fieldEdit", "setFieldEdit");
  const target = fieldEdit?._tag === "Delete" ? null : fieldEdit;
  const [shown, setShown] = useState<{
    readonly key: number;
    readonly target: FormTarget;
  } | null>(null);
  if (target !== null && target !== shown?.target) {
    setShown({ key: (shown?.key ?? 0) + 1, target });
  }
  return (
    <Popover
      onOpenChange={(open) => {
        if (!open) {
          setFieldEdit(null);
        }
      }}
      open={target !== null}
    >
      {shown === null ? null : (
        <FieldFormBody key={shown.key} target={shown.target} />
      )}
    </Popover>
  );
}
