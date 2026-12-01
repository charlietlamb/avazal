import { useComposer } from "@/components/chat/composer/frame/composer-context";
import { SendSchedule } from "@/components/chat/composer/schedule/send-schedule";
import { useConversationComposer } from "@/components/chat/composer/variants/conversation-composer-context";

export function ComposerSchedule() {
  const { actions, state } = useComposer();
  const schedule = useConversationComposer();
  if (!schedule.state.scheduleEnabled) {
    return null;
  }
  return (
    <SendSchedule
      control={{
        open: state.menu === "schedule",
        onOpenChange: (open) => actions.openMenu(open ? "schedule" : "none"),
      }}
      disabled={!state.ready}
      heading="Schedule message"
      initialPicking={schedule.state.picking}
      onPick={schedule.actions.schedule}
    />
  );
}
