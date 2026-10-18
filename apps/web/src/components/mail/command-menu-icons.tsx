import {
  CheckIcon,
  CircleHalfIcon,
  ClockIcon,
  GearSixIcon,
  HourglassIcon,
  type Icon,
  KeyboardIcon,
  NewspaperIcon,
  PencilSimpleIcon,
} from "@phosphor-icons/react";
import type { ActionIcon } from "@/mail/command-menu-items";

export const ACTION_ICONS: Record<ActionIcon, Icon> = {
  remind: ClockIcon,
  done: CheckIcon,
  compose: PencilSimpleIcon,
  shortcuts: KeyboardIcon,
  theme: CircleHalfIcon,
  settings: GearSixIcon,
  waiting: HourglassIcon,
  updates: NewspaperIcon,
};
