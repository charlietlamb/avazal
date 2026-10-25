import type { ReactNode } from "react";

export interface CommandMenuItem {
  readonly alwaysShown?: boolean;
  readonly hint: string | null;
  readonly icon: ReactNode;
  readonly key: string;
  readonly keywords: readonly string[];
  readonly label: string;
  readonly onSelect: () => void;
}

export interface CommandMenuGroup {
  readonly heading: string;
  readonly items: readonly CommandMenuItem[];
}

export type CommandSourceScope = "global" | "space";

export interface CommandSource {
  readonly groups: readonly CommandMenuGroup[];
  readonly placeholder?: string;
  readonly scope: CommandSourceScope;
}

export interface CommandMenuContents {
  readonly groups: readonly CommandMenuGroup[];
  readonly placeholder: string;
}
