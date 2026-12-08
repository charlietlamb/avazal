import { type ReactNode, type RefObject, useCallback } from "react";
import { useLogChainFocus } from "@/ledger/features/log/log-chain-focus";

export function LogScroll({
  children,
  scrollRef,
}: {
  readonly children: ReactNode;
  readonly scrollRef: RefObject<HTMLDivElement | null>;
}) {
  const focus = useLogChainFocus()?.focus;
  const attach = useCallback(
    (node: HTMLDivElement | null) => {
      scrollRef.current = node;
      if (!(node && focus)) {
        return;
      }
      const clear = () => focus(undefined);
      node.addEventListener("mouseleave", clear);
      return () => {
        node.removeEventListener("mouseleave", clear);
        scrollRef.current = null;
      };
    },
    [focus, scrollRef]
  );
  return (
    <div
      className="min-h-0 grow basis-0 overflow-y-auto px-(--panel-inset) pt-1 [scrollbar-width:none]"
      data-testid="log-scroll"
      ref={attach}
    >
      {children}
    </div>
  );
}
