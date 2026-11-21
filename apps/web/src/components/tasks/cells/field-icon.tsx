import type { TaskField } from "@avazal/schema/tasks/tasks";
import {
  CalendarBlankIcon,
  ChatCircleIcon,
  CheckSquareIcon,
  CircleDashedIcon,
  HashIcon,
  LinkSimpleIcon,
  StarIcon,
  TextAlignLeftIcon,
  ThumbsUpIcon,
  UserCircleIcon,
} from "@phosphor-icons/react";
import { PriorityBars } from "@/components/tasks/cells/priority-bars";

const ICONS = {
  Checkbox: CheckSquareIcon,
  Date: CalendarBlankIcon,
  Link: LinkSimpleIcon,
  Number: HashIcon,
  Person: UserCircleIcon,
  Rating: StarIcon,
  Ref: ChatCircleIcon,
  Text: TextAlignLeftIcon,
  Vote: ThumbsUpIcon,
} as const;

export function FieldIcon({ field }: { readonly field: TaskField }) {
  const { type } = field;
  if (type._tag === "Choice" && type.variant === "priority") {
    return <PriorityBars level={0} />;
  }
  const Icon =
    type._tag in ICONS
      ? ICONS[type._tag as keyof typeof ICONS]
      : CircleDashedIcon;
  return <Icon aria-hidden />;
}
