import { useState } from "react";
import type { FixtureState } from "@/components/dev/dev-states";
import { fixtureDraftRequests } from "@/components/dev/fixture-draft-requests";
import { FIXTURE_NOW } from "@/components/dev/mail-fixture-builders";
import {
  editAct,
  editLabel,
  editOverride,
  NO_EDITS,
} from "@/components/dev/mail-fixture-edits";
import { useFixtureSenders } from "@/components/dev/mail-fixture-senders";
import {
  fixtureDetails,
  fixtureInbox,
  fixtureThread,
} from "@/components/dev/mail-fixtures";
import { MailPreviewToolbar } from "@/components/dev/mail-preview-toolbar";
import { PREVIEW_USER } from "@/components/dev/preview-user";
import { useFixtureDraftActions } from "@/components/dev/use-fixture-draft-actions";
import { useFixtureSidebarData } from "@/components/dev/use-fixture-sidebar-data";
import { MailScreen } from "@/components/mail/mail-screen";
import { useMailNavigate } from "@/mail/mail-navigation";
import type { ComposeTarget } from "@/mail/mail-search";
import type { MailView } from "@/mail/mail-view";

export function MailPreview({
  compose,
  state,
  threadId,
  view,
}: {
  readonly compose: ComposeTarget | null;
  readonly state: FixtureState;
  readonly threadId: string | null;
  readonly view: MailView;
}) {
  const navigate = useMailNavigate();
  useFixtureSenders(state === "send-as");
  useFixtureSidebarData();
  const [edits, setEdits] = useState(NO_EDITS);
  const drafts = useFixtureDraftActions({
    details: fixtureDetails(edits, state),
    initialRequests: fixtureDraftRequests(state),
    setEdits,
  });
  return (
    <>
      <MailScreen
        actions={{
          act: (threadId, action) =>
            setEdits((current) => editAct(current, threadId, action)),
          connect: () => undefined,
          drafts,
          overridePending: false,
          retry: () => undefined,
          setLabel: (detail, labelId, choice) =>
            setEdits((current) =>
              editLabel(current, detail.sender.email, labelId, choice)
            ),
          setOverride: (thread, override) => {
            setEdits((current) =>
              editOverride(current, thread.fromEmail, override)
            );
            if (override?._tag === "SkipInbox") {
              navigate({ thread: undefined });
            }
          },
          undoSend: { available: () => false, run: () => undefined },
        }}
        compose={compose}
        inbox={fixtureInbox(state, view, edits)}
        now={FIXTURE_NOW}
        sendId={null}
        thread={fixtureThread(state, threadId, edits)}
        threadId={threadId}
        user={PREVIEW_USER}
        view={view}
      />
      <MailPreviewToolbar state={state} />
    </>
  );
}
