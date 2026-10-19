import type { ComponentProps } from "react";
import { CommandMenu } from "@/components/mail/command-menu";
import { ShortcutsSheet } from "@/components/mail/shortcuts-sheet";

export function MailOverlays(props: ComponentProps<typeof CommandMenu>) {
  return (
    <>
      <CommandMenu {...props} />
      <ShortcutsSheet />
    </>
  );
}
