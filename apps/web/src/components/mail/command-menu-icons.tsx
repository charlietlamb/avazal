import {
  ArrowBendUpRightIcon,
  CheckIcon,
  CircleHalfIcon,
  GearSixIcon,
  type Icon,
  KeyboardIcon,
  PencilSimpleIcon,
  SquaresFourIcon,
  TagIcon,
} from "@phosphor-icons/react";
import type { ActionIcon } from "@/mail/command-menu-items";

export const ACTION_ICONS: Record<ActionIcon, Icon> = {
  compose: PencilSimpleIcon,
  done: CheckIcon,
  label: TagIcon,
  move: ArrowBendUpRightIcon,
  settings: GearSixIcon,
  shortcuts: KeyboardIcon,
  theme: CircleHalfIcon,
  view: SquaresFourIcon,
};
