import { FooterHint } from "@/components/mail/commands/footer-hint";
import { SendLaterMenu } from "@/components/mail/sending/send-later-menu";
import type { CommandId } from "@/mail/commands/keymap";
import { useRunCommand } from "@/mail/commands/use-run-command";
import type {
  FooterHints,
  FooterHint as Hint,
} from "@/mail/reader/reader-hints";
import { useMailUiDispatch, useMailUiSelect } from "@/mail/state/use-mail-ui";

const SCHEDULE_HEADINGS: Partial<Record<CommandId, string>> = {
  "draft.schedule": "Send later",
  "scheduled.reschedule": "Reschedule to",
};

export function ReaderFooter({
  hints,
  onSchedule = () => undefined,
}: {
  readonly hints: FooterHints;
  readonly onSchedule?: (at: Date) => void;
}) {
  const run = useRunCommand();
  const dispatch = useMailUiDispatch();
  const scheduling = useMailUiSelect((state) => state.scheduling);
  const renderHint = (hint: Hint) => {
    const heading =
      hint.command === null ? undefined : SCHEDULE_HEADINGS[hint.command];
    if (heading !== undefined) {
      return (
        <SendLaterMenu
          control={{
            open: scheduling,
            onOpenChange: (open) => dispatch({ type: "scheduling", open }),
          }}
          heading={heading}
          key={hint.label}
          onPick={onSchedule}
          trigger={<FooterHint hint={hint} />}
        />
      );
    }
    const { command } = hint;
    return (
      <FooterHint
        hint={hint}
        key={hint.label}
        onClick={command === null ? undefined : () => run(command)}
      />
    );
  };
  return (
    <footer
      className="@container flex h-10 shrink-0 justify-center border-ring-line border-t-thin bg-fill-footer pr-10 pl-2"
      data-design="footer"
    >
      <div className="flex w-full min-w-0 max-w-150 items-center gap-4 overflow-hidden @max-md:[&>:not(:first-child)]:hidden">
        {hints.start.map(renderHint)}
        <span className="flex-1" />
        {hints.end.map(renderHint)}
      </div>
    </footer>
  );
}
