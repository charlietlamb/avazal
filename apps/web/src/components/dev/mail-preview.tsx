import { useState } from "react";
import { FIXTURE_NOW } from "@/components/dev/mail-fixture-builders";
import {
  editLabel,
  editOverride,
  NO_EDITS,
} from "@/components/dev/mail-fixture-edits";
import {
  type FixtureState,
  fixtureInbox,
  fixtureThread,
} from "@/components/dev/mail-fixtures";
import { MailPreviewToolbar } from "@/components/dev/mail-preview-toolbar";
import { MailScreen } from "@/components/mail/mail-screen";
import { useMailNavigate } from "@/mail/mail-navigation";
import type { MailView } from "@/mail/mail-view";

export function MailPreview({
  state,
  threadId,
  view,
}: {
  readonly state: FixtureState;
  readonly threadId: string | null;
  readonly view: MailView;
}) {
  const navigate = useMailNavigate();
  const [edits, setEdits] = useState(NO_EDITS);
  return (
    <>
      <MailScreen
        actions={{
          connect: () => undefined,
          labelFailed: false,
          overrideFailed: false,
          overridePending: false,
          retry: () => undefined,
          setLabel: (detail, labelId, choice) =>
            setEdits((current) =>
              editLabel(current, detail.sender.email, labelId, choice)
            ),
          setOverride: (detail, override) => {
            setEdits((current) =>
              editOverride(current, detail.sender.email, override)
            );
            if (override?._tag === "SkipInbox") {
              navigate({ thread: undefined });
            }
          },
        }}
        inbox={fixtureInbox(state, view, edits)}
        now={FIXTURE_NOW}
        thread={fixtureThread(state, threadId, edits)}
        threadId={threadId}
        userName="Charlie Lamb"
        view={view}
      />
      <MailPreviewToolbar state={state} />
    </>
  );
}
