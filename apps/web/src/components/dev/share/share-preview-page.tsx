import type { ShareableRef } from "@avazal/schema/access/object-ref";
import { useState } from "react";
import { ShareBackendContext, useShareBackend } from "@/access/share-api";
import { ShareAccessLine } from "@/components/access/share/share-access-line";
import { ShareDialog } from "@/components/access/share/share-dialog";
import { SHARE_STATES, type ShareFixture } from "@/components/dev/dev-states";
import { PreviewStateNav } from "@/components/dev/preview-state-nav";
import { createShareFixtureBackend } from "@/components/dev/share/share-fixture-backend";

const THREAD: ShareableRef = { _tag: "MailThread", id: "mthr_csv_export" };

const PREVIEW = {
  title: "CSV export drops rows over 10k",
  description: "CSV export drops rows over 10k · Lena Fischer, Mintlify",
  snippet:
    "Lena Fischer: Exports over 10,000 rows stop at row 9,998 since Tuesday. Can you check before Friday's billing run?",
};

function SharePreview({ shareRef }: { readonly shareRef: ShareableRef }) {
  const [open, setOpen] = useState(true);
  return (
    <>
      <main className="flex min-h-dvh justify-center bg-background p-10">
        <div className="flex w-110 flex-col gap-3">
          <p className="text-ink-faint text-xs">Thread side panel</p>
          <div className="rounded-panel bg-panel px-4 py-2 ring-1 ring-border-subtle ring-inset">
            <ShareAccessLine
              onShare={() => setOpen(true)}
              shareRef={shareRef}
            />
          </div>
        </div>
      </main>
      {open ? (
        <ShareDialog
          onClose={() => setOpen(false)}
          preview={PREVIEW}
          shareRef={shareRef}
        />
      ) : null}
    </>
  );
}

export function SharePreviewPage({
  live,
  state,
}: {
  readonly live: ShareableRef | null;
  readonly state: ShareFixture;
}) {
  const api = useShareBackend();
  const [backend] = useState(() =>
    live === null ? createShareFixtureBackend(state) : api
  );
  return (
    <ShareBackendContext value={backend}>
      <SharePreview shareRef={live ?? THREAD} />
      {live === null ? (
        <PreviewStateNav
          current={state}
          options={SHARE_STATES}
          to="/dev/share"
        />
      ) : null}
    </ShareBackendContext>
  );
}
