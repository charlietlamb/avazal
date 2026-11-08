import { SidePanel } from "@avazal/ui/components/side-panel/side-panel";
import { useRef } from "react";
import { ShortcutsGroup } from "@/components/mail/commands/shortcuts-group";
import { useMailUiDispatch, useMailUiSelect } from "@/mail/state/use-mail-ui";

const GROUPS = ["Navigate", "Thread", "Compose", "App"] as const;

export function ShortcutsSheet() {
  const open = useMailUiSelect((state) => state.overlay === "help");
  const dispatch = useMailUiDispatch();
  const list = useRef<HTMLDivElement>(null);
  const close = () => dispatch({ type: "overlay", overlay: "none" });
  return (
    <SidePanel initialFocus={list} onClose={close} open={open}>
      <SidePanel.Header>
        <SidePanel.Title>Keyboard shortcuts</SidePanel.Title>
        <SidePanel.Close label="Close shortcuts" />
      </SidePanel.Header>
      <SidePanel.Description>
        Every keyboard shortcut in mail, grouped by where it works
      </SidePanel.Description>
      <div
        className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-3 outline-none"
        ref={list}
        tabIndex={-1}
      >
        {GROUPS.map((group) => (
          <ShortcutsGroup group={group} key={group} />
        ))}
      </div>
    </SidePanel>
  );
}
