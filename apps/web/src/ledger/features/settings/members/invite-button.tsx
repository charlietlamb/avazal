import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { useState } from "react";
import { Button } from "@/ledger/components/controls/button";
import { plusGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { InviteDialog } from "@/ledger/features/settings/members/invite-dialog";

export function InviteButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)} variant="primary">
        <Icon glyph={plusGlyph} size={12} />
        Invite
      </Button>
      <DialogPresence value={open || null}>
        {() => <InviteDialog onClose={() => setOpen(false)} />}
      </DialogPresence>
    </>
  );
}
