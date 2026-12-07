import type { LinkOptions } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { SourceKind, SourceStatus } from "@/ledger/api/contract/source";

export interface SourceItem {
  readonly actions: ReactNode;
  readonly detail?: string;
  readonly id: string;
  readonly kind: SourceKind;
  readonly lastEvent?: { readonly at: string; readonly title: string };
  readonly link?: Pick<LinkOptions, "params" | "to">;
  readonly logo?: string;
  readonly name: string;
  readonly status: SourceStatus;
  readonly statusLabel?: string;
}
