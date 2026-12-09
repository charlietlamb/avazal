import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { Suspense } from "react";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { tuneGlyph } from "@/ledger/components/icon/glyphs/inbox-glyphs";
import { InboxTuneForm } from "@/ledger/features/inbox/inbox-tune-form";

export function InboxTune() {
  return (
    <Popover>
      <PopoverTrigger
        render={
          <IconButton
            aria-label="Tune Inbox"
            className="text-icon hover:text-ink"
            glyph={tuneGlyph}
            size={14}
          />
        }
      />
      <PopoverContent
        className="w-72 [scrollbar-gutter:auto]"
        side="bottom"
        sideOffset={20}
      >
        <Suspense fallback={<div className="h-62.5" />}>
          <InboxTuneForm />
        </Suspense>
      </PopoverContent>
    </Popover>
  );
}
