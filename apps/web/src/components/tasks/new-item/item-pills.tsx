import {
  EMPTY_VALUE,
  type FieldValue,
  type TaskField,
} from "@avazal/schema/tasks/tasks";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import {
  CalendarBlankIcon,
  CircleDashedIcon,
  DotsThreeIcon,
  GitBranchIcon,
  GitPullRequestIcon,
  UserCircleIcon,
} from "@phosphor-icons/react";
import { type Dispatch, type SetStateAction, useState } from "react";
import { FIELD_EDITORS } from "@/components/tasks/cells/editors/field-editors";
import { FieldView } from "@/components/tasks/cells/field-view";
import { PriorityBars } from "@/components/tasks/cells/priority-bars";
import { GithubPicker } from "@/components/tasks/github/github-picker";
import { useTasks } from "@/components/tasks/tasks-context";
import {
  type ItemDraft,
  type itemFields,
  withDraftValue,
} from "@/tasks/new-item/item-draft";

const PILL =
  "flex h-7 min-w-0 shrink-0 items-center gap-1.5 rounded-lg px-2.5 font-medium text-ink text-xs leading-4 inset-ring inset-ring-line-strong outline-none hover:bg-alpha-4 focus-visible:inset-ring-ink-muted disabled:opacity-60 data-popup-open:bg-alpha-4 [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-icon";

export const SQUARE_PILL = cn(PILL, "w-7 justify-center px-0");

const SET = "bg-alpha-4";

function FieldIcon({ field }: { readonly field: TaskField }) {
  switch (field.type._tag) {
    case "Person":
      return <UserCircleIcon />;
    case "Date":
      return <CalendarBlankIcon />;
    default:
      return field.type._tag === "Choice" &&
        field.type.variant === "priority" ? (
        <PriorityBars level={0} />
      ) : (
        <CircleDashedIcon />
      );
  }
}

function FieldPill({
  field,
  loading,
  onChange,
  value,
}: {
  readonly field: TaskField;
  readonly loading: boolean;
  readonly onChange: (value: FieldValue) => void;
  readonly value: FieldValue | undefined;
}) {
  const { today } = useTasks();
  const Editor = FIELD_EDITORS[field.type._tag];
  const view =
    value === undefined ? (
      <>
        <FieldIcon field={field} />
        {field.name}
      </>
    ) : (
      <>
        {field.type._tag === "Date" ? <CalendarBlankIcon /> : null}
        <FieldView
          context={{ done: false, faint: false, place: "pane", today }}
          field={field}
          value={value}
        />
      </>
    );
  if (loading || Editor === undefined) {
    return (
      <span className={PILL} data-design="todo-new-pill">
        {view}
      </span>
    );
  }
  return (
    <Editor
      design="todo-new-pill"
      field={field}
      lane={cn(PILL, value !== undefined && SET)}
      save={onChange}
      value={value ?? EMPTY_VALUE}
      view={view}
    />
  );
}

function MoreFields({
  fields,
  onReveal,
}: {
  readonly fields: readonly TaskField[];
  readonly onReveal: (field: TaskField) => void;
}) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger aria-label="More fields" className={SQUARE_PILL}>
        <DotsThreeIcon weight="bold" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>More fields in this list</DropdownMenuLabel>
          {fields.map((field) => (
            <DropdownMenuItem key={field.id} onClick={() => onReveal(field)}>
              <FieldIcon field={field} />
              {field.name}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ItemPills({
  draft,
  fields,
  loading,
  setDraft,
}: {
  readonly draft: ItemDraft;
  readonly fields: ReturnType<typeof itemFields>;
  readonly loading: boolean;
  readonly setDraft: Dispatch<SetStateAction<ItemDraft>>;
}) {
  const [revealed, setRevealed] = useState<readonly string[]>([]);
  const shown = fields.rest.filter(
    (field) =>
      revealed.includes(field.id) || draft.values[field.id] !== undefined
  );
  const pills = [...fields.roles, ...shown];
  const hidden = fields.rest.filter((field) => !shown.includes(field));
  const { development } = draft;
  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      data-design="todo-new-pills"
    >
      {pills.map((field) => (
        <FieldPill
          field={field}
          key={field.id}
          loading={loading}
          onChange={(value) =>
            setDraft((current) => withDraftValue(current, field.id, value))
          }
          value={draft.values[field.id]}
        />
      ))}
      {pills.length === 0 ? null : (
        <span aria-hidden className="mx-1 h-3.5 w-px shrink-0 bg-hairline" />
      )}
      <GithubPicker
        onClear={
          development === null
            ? undefined
            : () => setDraft((current) => ({ ...current, development: null }))
        }
        onPick={(link) =>
          setDraft((current) => ({ ...current, development: link }))
        }
      >
        <button
          className={cn(PILL, development !== null && SET)}
          data-design="todo-new-pill"
          disabled={loading}
          type="button"
        >
          {development?.kind === "pull" ? (
            <GitPullRequestIcon />
          ) : (
            <GitBranchIcon />
          )}
          <span className="truncate">
            {development?.label ?? "Branch or PR"}
          </span>
        </button>
      </GithubPicker>
      {hidden.length === 0 || loading ? null : (
        <MoreFields
          fields={hidden}
          onReveal={(field) => setRevealed((ids) => [...ids, field.id])}
        />
      )}
    </div>
  );
}
