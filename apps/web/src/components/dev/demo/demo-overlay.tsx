import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { KbdChord } from "@avazal/ui/components/kbd";
import { XIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { demoPresetsQuery } from "./demo-api";
import { DemoPanel } from "./demo-panel";

const TOGGLE = "mod+shift+d";

const isToggle = (event: KeyboardEvent) =>
  (event.metaKey || event.ctrlKey) && event.shiftKey && event.code === "KeyD";

export default function DemoOverlay() {
  const sandbox = useQuery(demoPresetsQuery);
  const [open, setOpen] = useState(false);
  const enabled = sandbox.isSuccess;

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      if (isToggle(event)) {
        event.preventDefault();
        setOpen((shown) => !shown);
      }
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled]);

  if (!(enabled && open)) {
    return null;
  }
  return (
    <aside className="fixed right-4 bottom-4 z-50 flex max-h-[70vh] w-80 flex-col rounded-lg bg-menu p-3 shadow-dropdown">
      <DemoPanel autoFocus className="overflow-y-auto">
        <span className="flex items-center gap-1">
          <KbdChord keys={TOGGLE} />
          <IconButton
            aria-label="Hide demo controls"
            onClick={() => setOpen(false)}
          >
            <XIcon />
          </IconButton>
        </span>
      </DemoPanel>
    </aside>
  );
}
