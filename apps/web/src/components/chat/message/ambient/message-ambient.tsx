import { useAmbientPill } from "@/ambient/use-ambient-pill";
import { AmbientLinkPill } from "@/components/chat/message/ambient/ambient-link-pill";
import { AmbientRunPill } from "@/components/chat/message/ambient/ambient-run-pill";
import { useMessage } from "@/components/chat/message/message-context";

export function MessageAmbient() {
  const { message } = useMessage().state;
  const { pill, undo } = useAmbientPill(message);
  if (pill === null) {
    return null;
  }
  return (
    <div className="flex pt-1.5">
      {pill._tag === "Run" ? (
        <AmbientRunPill run={pill.run} />
      ) : (
        <AmbientLinkPill link={pill.link} onUndo={undo} undo={pill.undo} />
      )}
    </div>
  );
}
