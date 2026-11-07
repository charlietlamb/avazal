import type { CommandId } from "@/mail/commands/keymap";
import { useMailNavigate } from "@/mail/state/mail-navigation";
import {
  useDraftEditor,
  useMailUiDispatch,
  useScheduledHandle,
} from "@/mail/state/use-mail-ui";

type ReaderCommand =
  | "draft.schedule"
  | "draft.discard"
  | "draft.nextGap"
  | "scheduled.sendNow"
  | "scheduled.reschedule"
  | "scheduled.cancel"
  | "scheduled.close";

export function useReaderCommands(): Record<
  ReaderCommand & CommandId,
  () => void
> {
  const editor = useDraftEditor();
  const scheduled = useScheduledHandle();
  const dispatch = useMailUiDispatch();
  const navigate = useMailNavigate();
  const openSchedule = () => dispatch({ type: "scheduling", open: true });
  return {
    "draft.schedule": openSchedule,
    "draft.discard": () => editor.current?.discard(),
    "draft.nextGap": () => editor.current?.nextGap(),
    "scheduled.sendNow": () => scheduled.current?.sendNow(),
    "scheduled.reschedule": openSchedule,
    "scheduled.cancel": () => scheduled.current?.cancel(),
    "scheduled.close": () => navigate({ send: undefined }),
  };
}
