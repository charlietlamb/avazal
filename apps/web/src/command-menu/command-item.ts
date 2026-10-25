import type { CommandMenuItem } from "@/command-menu/command-menu-types";

export const commandItem = (
  item: Omit<CommandMenuItem, "keywords">
): CommandMenuItem => ({ ...item, keywords: [item.label, item.hint ?? ""] });
