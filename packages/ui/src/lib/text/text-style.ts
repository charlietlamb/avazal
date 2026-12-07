import { cn } from "@avazal/ui/lib/utils";

export interface TextStyleFlags {
  readonly bold?: boolean;
  readonly code?: boolean;
  readonly italic?: boolean;
  readonly strike?: boolean;
  readonly underline?: boolean;
}

export const styleClass = (style: TextStyleFlags | undefined) =>
  cn(
    style?.bold && "font-bold text-ink",
    style?.italic && "italic",
    style?.underline && "underline underline-offset-3",
    style?.strike && "text-ink-faint line-through",
    style?.code && "code-inline"
  );
