import type { FieldKind, TaskField } from "@avazal/schema/tasks";
import {
  ArrowFatUpIcon,
  CalendarBlankIcon,
  CellSignalHighIcon,
  ChatCircleIcon,
  CheckSquareIcon,
  HashIcon,
  type Icon,
  LinkSimpleIcon,
  ListBulletsIcon,
  ListChecksIcon,
  QuestionIcon,
  StarIcon,
  TextAlignLeftIcon,
  UserIcon,
} from "@phosphor-icons/react";

const ICONS: Readonly<Record<FieldKind, Icon>> = {
  Text: TextAlignLeftIcon,
  Choice: ListBulletsIcon,
  Person: UserIcon,
  Date: CalendarBlankIcon,
  Number: HashIcon,
  Checkbox: CheckSquareIcon,
  Rating: StarIcon,
  Vote: ArrowFatUpIcon,
  Link: LinkSimpleIcon,
  Ref: ChatCircleIcon,
  Unknown: QuestionIcon,
};

const iconOf = (field: TaskField): Icon => {
  if (field.role === "title") {
    return ListChecksIcon;
  }
  if (field.role === "priority") {
    return CellSignalHighIcon;
  }
  return ICONS[field.type._tag];
};

export function FieldIcon({ field }: { readonly field: TaskField }) {
  const Glyph = iconOf(field);
  return <Glyph aria-hidden className="size-3.25 shrink-0 text-ink-faint" />;
}
