import type { ReactNode } from "react";
import type { RailSpace } from "@/components/shell/rail/rail-spaces";
import type { OpenTab } from "@/tabs/store/tab-schema";

export type CommandMenuApp = "all" | RailSpace;

export type CommandMenuPage = "theme";

export interface CommandMenuItem {
  readonly app?: RailSpace;
  readonly count?: number;
  readonly demoted?: boolean;
  readonly hint: string | null;
  readonly icon: ReactNode;
  readonly keepOpen?: boolean;
  readonly key: string;
  readonly keywords: readonly string[];
  readonly label: string;
  readonly onSelect: () => void;
  readonly tab?: OpenTab;
  readonly unread?: boolean;
}

type CommandGroupKind = "commands" | "places";

type CommandGroupShown = "always" | "browsing" | "searching";

export interface CommandMenuGroup {
  readonly heading: string;
  readonly items: readonly CommandMenuItem[];
  readonly kind?: CommandGroupKind;
  readonly shown?: CommandGroupShown;
}

export type CommandSourceScope = "global" | "space";

export type CommandSearch = (query: string) => void;

export interface CommandSource {
  readonly app?: RailSpace;
  readonly groups: readonly CommandMenuGroup[];
  readonly scope: CommandSourceScope;
  readonly search?: CommandSearch;
}

export interface CommandMenuContents {
  readonly groups: readonly CommandMenuGroup[];
  readonly search: CommandSearch | null;
  readonly searchApp?: RailSpace;
}

export interface CommandMenuSection {
  readonly heading: string | null;
  readonly items: readonly CommandMenuItem[];
}

export interface CommandMenuView {
  readonly searchText: string | null;
  readonly sections: readonly CommandMenuSection[];
}
