import type { ListFieldKind, TaskField } from "@avazal/schema/tasks/tasks";
import {
  CalendarBlankIcon,
  CaretCircleDownIcon,
  ChatCircleIcon,
  CheckSquareIcon,
  CircleDashedIcon,
  ClockCounterClockwiseIcon,
  ClockIcon,
  EnvelopeSimpleIcon,
  FileTextIcon,
  HashIcon,
  type Icon,
  LinkSimpleIcon,
  NoteIcon,
  NumberSquareOneIcon,
  PaperclipIcon,
  PencilSimpleIcon,
  PhoneIcon,
  StarIcon,
  TextAlignLeftIcon,
  ThumbsUpIcon,
  UserCircleIcon,
  UserPlusIcon,
} from "@phosphor-icons/react";
import { PriorityBars } from "@/components/tasks/cells/priority-bars";
import {
  type ListFieldType,
  listKindOf,
} from "@/tasks/fields/list-field-types";

const LIST_FIELD_ICONS: Readonly<Record<ListFieldKind, Icon>> = {
  text: TextAlignLeftIcon,
  number: NumberSquareOneIcon,
  select: CaretCircleDownIcon,
  person: UserCircleIcon,
  date: CalendarBlankIcon,
  checkbox: CheckSquareIcon,
  rating: StarIcon,
  vote: ThumbsUpIcon,
  link: LinkSimpleIcon,
  email: EnvelopeSimpleIcon,
  phone: PhoneIcon,
  message: ChatCircleIcon,
  channel: HashIcon,
  canvas: NoteIcon,
  attachment: PaperclipIcon,
  reference: FileTextIcon,
  created_by: UserPlusIcon,
  last_edited_by: PencilSimpleIcon,
  created_time: ClockIcon,
  last_edited_time: ClockCounterClockwiseIcon,
};

export const fieldTypeIcon = (type: ListFieldType): Icon =>
  type.id === "status" ? CircleDashedIcon : LIST_FIELD_ICONS[type.kind];

export function FieldIcon({ field }: { readonly field: TaskField }) {
  const { type } = field;
  if (type._tag === "Choice" && type.variant === "priority") {
    return <PriorityBars level={0} />;
  }
  const kind = listKindOf(type);
  const Icon =
    kind === null || (type._tag === "Choice" && type.variant === "status")
      ? CircleDashedIcon
      : LIST_FIELD_ICONS[kind];
  return <Icon aria-hidden />;
}
