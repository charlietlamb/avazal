import type { Icon } from "@phosphor-icons/react";

export interface ScopeItem {
  readonly icon?: Icon;
  readonly id: string;
  readonly meta?: string;
  readonly name: string;
  readonly pendingMeta?: string;
  readonly selected: boolean;
}
