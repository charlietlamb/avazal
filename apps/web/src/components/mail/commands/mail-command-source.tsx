import { useMailCommandSource } from "@/mail/commands/use-mail-command-source";

export function MailCommandSource(
  props: Parameters<typeof useMailCommandSource>[0]
) {
  useMailCommandSource(props);
  return null;
}
