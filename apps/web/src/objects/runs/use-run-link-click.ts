import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { useRouter } from "@tanstack/react-router";
import type { MouseEvent } from "react";
import { isPlainClick } from "@/lib/input/plain-click";
import { openRunPane } from "@/panes/pane-store";

export const useRunLinkClick = (run: AgentRunId) => {
  const router = useRouter();
  return (event: MouseEvent<HTMLElement>) => {
    if (!isPlainClick(event)) {
      return;
    }
    const { href } = router.buildLocation({
      to: "/agents",
      search: { run },
    });
    if (openRunPane(href, event.currentTarget) !== null) {
      event.preventDefault();
    }
  };
};
