import { useMutation, useQueryClient } from "@tanstack/react-query";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { moreGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Menu } from "@/ledger/components/menu/menu";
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
    <Menu>
      <Menu.Trigger
        render={<IconButton aria-label="More" glyph={moreGlyph} />}
      />
      <Menu.Popup>
        <Menu.Item onClick={() => run.mutate(triggerId)}>Run now</Menu.Item>
      </Menu.Popup>
    </Menu>
  );
}
