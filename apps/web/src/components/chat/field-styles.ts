import { INLINE_FIELD, INSET_FIELD } from "@avazal/ui/lib/field";
import { cn } from "@avazal/ui/lib/utils";

export const FIELD = INSET_FIELD;

export const FIELD_INVALID =
  "ring-destructive/60 focus-within:ring-destructive/60";

export const FIELD_INPUT = cn(INLINE_FIELD, "leading-4");

export const FIELD_LABEL = "font-medium text-ink-secondary text-xs";

export const FIELD_HINT = "text-ink-subtle text-xs";

export const FIELD_COUNT = "text-2xs text-ink-subtle tabular-nums leading-3.5";
