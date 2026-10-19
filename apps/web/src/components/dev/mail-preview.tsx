import { useState } from "react";
import { fixtureDraftRequests } from "@/components/dev/fixture-draft-requests";
import { FIXTURE_NOW } from "@/components/dev/mail-fixture-builders";
import {
  editArchive,
  editLabel,
  editOverride,
  NO_EDITS,
} from "@/components/dev/mail-fixture-edits";
import {
  type FixtureState,
  fixtureDetails,
  fixtureInbox,
  fixtureThread,
} from "@/components/dev/mail-fixtures";
import { MailPreviewToolbar } from "@/components/dev/mail-preview-toolbar";
import { PREVIEW_USER } from "@/components/dev/preview-user";
import { useFixtureDraftActions } from "@/components/dev/use-fixture-draft-actions";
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
  const [edits, setEdits] = useState(NO_EDITS);
  const drafts = useFixtureDraftActions({
    details: fixtureDetails(edits),
    initialRequests: fixtureDraftRequests(state),
    setEdits,
  });
  return (
    <>
      <MailScreen
        actions={{
          archive: (threadId) =>
            setEdits((current) => editArchive(current, threadId)),
          archiveFailed: false,
          connect: () => undefined,
          connectError:
            state === "disconnected"
              ? "Gmail could not be connected. Try again."
              : null,
          drafts,
          labelFailed: false,
          overrideFailed: false,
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
        }}
        compose={compose}
        inbox={fixtureInbox(state, view, edits)}
        now={FIXTURE_NOW}
        thread={fixtureThread(state, threadId, edits)}
        threadId={threadId}
        user={PREVIEW_USER}
        view={view}
      />
      <MailPreviewToolbar state={state} />
    </>
  );
}
