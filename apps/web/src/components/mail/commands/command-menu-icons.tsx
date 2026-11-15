import {
  ArrowBendUpRightIcon,
  CheckIcon,
  EnvelopeSimpleIcon,
  type Icon,
  PencilSimpleIcon,
  ShareFatIcon,
  SquaresFourIcon,
  TagIcon,
} from "@phosphor-icons/react";
import type { ActionIcon } from "@/mail/commands/command-menu-items";

export const ACTION_ICONS: Record<ActionIcon, Icon> = {
  compose: PencilSimpleIcon,
  done: CheckIcon,
  forward: ShareFatIcon,
  label: TagIcon,
  move: ArrowBendUpRightIcon,
  read: EnvelopeSimpleIcon,
  view: SquaresFourIcon,
};
