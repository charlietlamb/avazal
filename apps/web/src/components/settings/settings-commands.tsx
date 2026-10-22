import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { MailOverlays } from "@/components/mail/mail-overlays";
import { labelsQuery } from "@/mail/mail-queries";
import { isMenuOverlay } from "@/mail/mail-ui-state";
import { useMailKeymap } from "@/mail/use-mail-keymap";
import { useMailUiSelect } from "@/mail/use-mail-ui";
import { RunCommandContext } from "@/mail/use-run-command";
import { useSettingsCommands } from "@/settings/use-settings-commands";

const NEVER = () => false;
const NONE = [] as const;

export function SettingsCommands({
  children,
}: {
  readonly children: ReactNode;
}) {
  const overlay = useMailUiSelect((state) => state.overlay);
  const run = useSettingsCommands();
  const labels = useQuery(labelsQuery()).data ?? NONE;
  useMailKeymap({
    context: {
      composing: false,
      threadOpen: false,
      menuOpen: isMenuOverlay(overlay),
      helpOpen: overlay === "help",
      scheduledOpen: false,
    },
    canDraft: NEVER,
    canFillGap: NEVER,
    canSend: NEVER,
    canUndo: NEVER,
    run,
  });
  return (
    <RunCommandContext value={run}>
      {children}
      <MailOverlays
        detail={null}
        entries={NONE}
        labels={labels}
        threads={NONE}
      />
    </RunCommandContext>
  );
}
