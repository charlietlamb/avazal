import {
  ArrowBendUpRightIcon,
  CheckIcon,
  CircleHalfIcon,
  EnvelopeSimpleIcon,
  GearSixIcon,
  type Icon,
  KeyboardIcon,
  PencilSimpleIcon,
  ShareFatIcon,
  SquaresFourIcon,
  TagIcon,
} from "@phosphor-icons/react";
import type { ActionIcon } from "@/mail/command-menu-items";

export const ACTION_ICONS: Record<ActionIcon, Icon> = {
  compose: PencilSimpleIcon,
  done: CheckIcon,
  forward: ShareFatIcon,
  label: TagIcon,
  move: ArrowBendUpRightIcon,
  read: EnvelopeSimpleIcon,
  settings: GearSixIcon,
  shortcuts: KeyboardIcon,
  theme: CircleHalfIcon,
  view: SquaresFourIcon,
};
