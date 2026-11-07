import { cn } from "@avazal/ui/lib/utils";
import { useComposer } from "@/components/chat/composer/frame/composer-context";
import { CaretDownIcon } from "@/components/chat/composer/frame/composer-icons";
import { useConversationComposer } from "@/components/chat/composer/variants/conversation-composer-context";
import { SendLaterMenu } from "@/components/mail/sending/send-later-menu";

export function ComposerSchedule() {
  const { actions, state } = useComposer();
  const schedule = useConversationComposer();
  if (!schedule.state.scheduleEnabled) {
    return null;
  }
  return (
    <>
      <span
        className={cn(
          "h-3 w-px shrink-0",
          state.ready ? "bg-brand-key" : "bg-border"
        )}
      />
      <SendLaterMenu
        control={{
          open: state.menu === "schedule",
          onOpenChange: (open) => actions.openMenu(open ? "schedule" : "none"),
        }}
        disabled={!state.ready}
        heading="Schedule message"
        initialPicking={schedule.state.picking}
        onPick={schedule.actions.schedule}
        trigger={
          <button
            aria-label="Schedule message"
            className="flex h-6 w-5.5 items-center justify-center rounded-r-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-default aria-expanded:bg-primary-foreground/12"
            onMouseDown={(event) => event.preventDefault()}
            type="button"
          >
            <CaretDownIcon strokeWidth="1.6" />
          </button>
        }
      />
    </>
  );
}
