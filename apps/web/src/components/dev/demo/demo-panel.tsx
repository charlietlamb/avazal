import { cn } from "@avazal/ui/lib/utils";
import { type ReactNode, useRef } from "react";
import { DemoContext } from "./demo-context";
import { DemoLog } from "./demo-log";
import { DemoPresetGroups } from "./demo-preset-groups";
import { DemoTransport } from "./demo-transport";
import { useDemoControls } from "./use-demo-controls";
import { useDemoKeys } from "./use-demo-keys";

const UNAVAILABLE =
  "Demo triggers need the demo stack: run bun run demo:up (DEV_SANDBOX on).";

export function DemoPanel({
  autoFocus = false,
  children,
  className,
  heading = true,
}: {
  readonly autoFocus?: boolean;
  readonly children?: ReactNode;
  readonly className?: string;
  readonly heading?: boolean;
}) {
  const controls = useDemoControls();
  const root = useRef<HTMLElement | null>(null);
  useDemoKeys(root, controls);
  return (
    <DemoContext value={controls}>
      <section
        aria-label="Demo controls"
        className={cn("flex min-h-0 flex-col gap-4 outline-none", className)}
        ref={(node) => {
          root.current = node;
          if (autoFocus) {
            node?.focus();
          }
        }}
        tabIndex={-1}
      >
        {heading ? (
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-medium text-ink text-label">Demo controls</h2>
            {children}
          </header>
        ) : null}
        {controls.unavailable ? (
          <p className="text-ink-muted text-xs">{UNAVAILABLE}</p>
        ) : (
          <>
            <DemoTransport />
            <DemoLog />
            <DemoPresetGroups />
          </>
        )}
      </section>
    </DemoContext>
  );
}
