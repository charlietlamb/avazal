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
import { pillClass } from "@avazal/ui/lib/pill";
import { cn } from "@avazal/ui/lib/utils";
import {
  CalendarBlankIcon,
  CircleDashedIcon,
  DotsThreeIcon,
  UserCircleIcon,
} from "@phosphor-icons/react";
import { type Dispatch, type SetStateAction, useState } from "react";
import { FIELD_EDITORS } from "@/components/tasks/cells/editors/field-editors";
import { FieldView } from "@/components/tasks/cells/field-view";
import { PriorityBars } from "@/components/tasks/cells/priority-bars";
import { useTasks } from "@/components/tasks/tasks-context";
import {
  type ItemDraft,
  type itemFields,
  withDraftValue,
} from "@/tasks/new-item/item-draft";

const GLYPHS = "min-w-0 [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-icon";

const pill = (on = false) => pillClass({ on, variant: "action" }, GLYPHS);

export const SQUARE_PILL = cn(pill(), "w-7 justify-center px-0");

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
      <span className={pill()} data-design="todo-new-pill">
        {view}
      </span>
    );
  }
  return (
    <Editor
      design="todo-new-pill"
      field={field}
      lane={pill(value !== undefined)}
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
      {hidden.length === 0 || loading ? null : (
        <MoreFields
          fields={hidden}
          onReveal={(field) => setRevealed((ids) => [...ids, field.id])}
        />
      )}
    </div>
  );
}
