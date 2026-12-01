import { SendSchedule } from "@/components/chat/composer/schedule/send-schedule";
import { SendButton } from "@/components/chat/composer/toolbar/send-button";
import { useMailUiDispatch, useMailUiSelect } from "@/mail/state/use-mail-ui";

export function MailSend({
  blocked,
  onSchedule,
  onSend,
  sending,
}: {
  readonly blocked: boolean;
  readonly onSchedule: (at: Date) => void;
  readonly onSend: () => void;
  readonly sending: boolean;
}) {
  const dispatch = useMailUiDispatch();
  const scheduling = useMailUiSelect((state) => state.scheduling);
  const ready = !(blocked || sending);
  return (
    <SendButton
      keys="mod+enter"
      label={sending ? "Sending…" : "Send"}
      onSubmit={onSend}
      ready={ready}
      size="md"
    >
      <SendSchedule
        control={{
          open: scheduling,
          onOpenChange: (open) => dispatch({ type: "scheduling", open }),
        }}
        disabled={!ready}
        heading="Send later"
        onPick={onSchedule}
        size="md"
      />
    </SendButton>
  );
}
