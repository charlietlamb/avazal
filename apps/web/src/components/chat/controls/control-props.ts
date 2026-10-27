import type { AppControl } from "@/chat/app-content/app-content";

export type ControlKind = AppControl["kind"];

export interface ControlProps<K extends ControlKind> {
  readonly control: Extract<AppControl, { kind: K }>;
  readonly id: string;
  readonly label: string;
}
