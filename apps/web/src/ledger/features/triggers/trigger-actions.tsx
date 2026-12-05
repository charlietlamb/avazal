import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { moreGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import {
  runTriggerMutation,
  triggerKeys,
} from "@/ledger/queries/trigger-queries";

export function TriggerActions({ triggerId }: { readonly triggerId: string }) {
  const queryClient = useQueryClient();
  const run = useMutation({
    ...runTriggerMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: triggerKeys.all }),
  });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<IconButton aria-label="More" glyph={moreGlyph} />}
      />
      <DropdownMenuContent look="compact">
        <DropdownMenuItem
          density="compact"
          onClick={() => run.mutate(triggerId)}
        >
          Run now
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
