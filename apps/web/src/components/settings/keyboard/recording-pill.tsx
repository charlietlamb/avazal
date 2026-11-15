import { Badge } from "@avazal/ui/components/badge/badge";
import { KbdChord } from "@avazal/ui/components/kbd";
import { useEditor } from "@/components/settings/keyboard/keyboard-editor-context";
import { useKeyRecorder } from "@/keyboard/use-key-recorder";

export function RecordingPill() {
  const { actions } = useEditor();
  const first = useKeyRecorder({
    active: true,
    onCancel: actions.cancel,
    onRecord: actions.record,
  });
  return (
    <span
      className="flex h-6 items-center gap-1.5 rounded-md bg-brand/15 px-2 ring-1 ring-brand ring-inset"
      role="status"
    >
      {first === null ? (
        <>
          <Badge variant="dot" />
          <span className="font-medium text-ink text-xs leading-4">
            Press a key
          </span>
          <span className="text-2xs text-ink-muted leading-4">
            esc to cancel
          </span>
        </>
      ) : (
        <>
          <KbdChord keys={first} />
          <span className="text-2xs text-ink-muted leading-4">then…</span>
        </>
      )}
    </span>
  );
}
