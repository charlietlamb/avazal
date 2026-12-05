import type { MemberKind, WorkState } from "../schema/work";

type LifecycleType =
  | "opened"
  | "closed"
  | "reopened"
  | "merged"
  | "split"
  | "settled";

export interface Lifecycle {
  readonly data: Readonly<Record<string, unknown>>;
  readonly members?: readonly string[];
  readonly type: LifecycleType;
  readonly workId: string;
}

export interface ItemRow {
  readonly anchor: string;
  readonly id: string;
  readonly lastAt: Date;
  readonly mergedInto?: string;
  readonly openedAt: Date;
  readonly state: WorkState;
}

export type Logged = Pick<ItemRow, "state" | "mergedInto">;

export interface MemberRow {
  readonly confidence?: number;
  readonly kind: MemberKind;
  readonly subject: string;
  readonly via?: string;
  readonly workId: string;
}

export interface Plan {
  readonly events: readonly Lifecycle[];
  readonly items: readonly ItemRow[];
  readonly members: readonly MemberRow[];
}
