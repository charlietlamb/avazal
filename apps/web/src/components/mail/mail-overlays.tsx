import { CommandMenu } from "@/components/mail/command-menu";
import { ShortcutsSheet } from "@/components/mail/shortcuts-sheet";

export function MailOverlays() {
  return (
    <>
      <CommandMenu />
      <ShortcutsSheet />
    </>
  );
}
