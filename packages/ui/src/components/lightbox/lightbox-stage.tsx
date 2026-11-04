import { useGutterDismiss } from "@avazal/ui/hooks/use-gutter-dismiss";
import { type ReactNode, useRef } from "react";

export function LightboxStage({
  children,
  onDismiss,
}: {
  readonly children: ReactNode;
  readonly onDismiss: () => void;
}) {
  const stage = useRef<HTMLDivElement | null>(null);
  useGutterDismiss(stage, onDismiss);
  return (
    <div
      className="relative flex min-h-0 flex-1 items-center justify-center px-16 py-14.25"
      data-lightbox-stage=""
      ref={stage}
    >
      {children}
    </div>
  );
}
