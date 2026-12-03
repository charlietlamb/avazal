import type { SourceTag } from "@avazal/schema/ambient/triggers/trigger";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { useWhen } from "@/components/triggers/when/when-context";
import { RemoveGlyph } from "@/components/triggers/when/when-icons";
import { findSource } from "@/triggers/when-values";

export function RemoveSource({
  label,
  tag,
}: {
  readonly label: string;
  readonly tag: SourceTag;
}) {
  const { actions, state } = useWhen();
  if (findSource(state.when, tag) === undefined) {
    return null;
  }
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={() => actions.remove(tag)}>
        <RemoveGlyph />
        <span className="min-w-0 flex-1 truncate">{label}</span>
      </DropdownMenuItem>
    </>
  );
}
