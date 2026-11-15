import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { useRouter } from "@tanstack/react-router";
import type { KeyboardEvent, MouseEvent } from "react";
import { isPlainClick } from "@/lib/input/plain-click";
import { openRunPane } from "@/panes/pane-store";

export const useRunLinkClick = (run: AgentRunId) => {
  const router = useRouter();
  const open = (origin: HTMLElement) =>
    openRunPane(
      router.buildLocation({ to: "/agents", search: { run } }).href,
      origin
    ) !== null;
  return {
    onClick: (event: MouseEvent<HTMLElement>) => {
      if (isPlainClick(event) && open(event.currentTarget)) {
        event.preventDefault();
      }
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.key === " " && open(event.currentTarget)) {
        event.preventDefault();
      }
    },
  };
};
