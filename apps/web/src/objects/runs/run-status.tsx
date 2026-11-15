import type { RunState } from "@avazal/schema/agents/runs/events";
import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import { CheckIcon, XIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";

const GLYPH_SIZE = 10;

const GLYPHS: Readonly<Record<RunState, ReactNode>> = {
  queued: <RingSpinner size={GLYPH_SIZE} strokeWidth={1.6} />,
  working: <RingSpinner size={GLYPH_SIZE} strokeWidth={1.6} />,
  needs_input: <span className="size-1.5 shrink-0 rounded-full bg-current" />,
  review: <CheckIcon aria-hidden="true" weight="bold" />,
  done: <CheckIcon aria-hidden="true" weight="bold" />,
  failed: <XIcon aria-hidden="true" weight="bold" />,
  cancelled: <XIcon aria-hidden="true" weight="bold" />,
};

export const isQuietRun = (state: RunState) =>
  state === "done" || state === "failed" || state === "cancelled";

export const RunStatusGlyph = ({ state }: { readonly state: RunState }) =>
  GLYPHS[state];
