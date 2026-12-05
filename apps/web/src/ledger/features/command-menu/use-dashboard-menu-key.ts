import { useEffect } from "react";
import { toggleDashboardMenu } from "@/ledger/features/command-menu/dashboard-menu-store";

const isMenuToggle = (event: KeyboardEvent) =>
  event.key.toLowerCase() === "k" &&
  (event.metaKey || event.ctrlKey) &&
  !(event.shiftKey || event.altKey);

export function useDashboardMenuKey() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isMenuToggle(event)) {
        event.preventDefault();
        toggleDashboardMenu();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
