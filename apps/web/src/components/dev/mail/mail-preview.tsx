import type { OutboxId } from "@avazal/schema/mail/sending/outbox";
import { panelUndo } from "@avazal/ui/lib/notifications/panel-toasts";
import { useState } from "react";
import { DESIGN_NOW } from "@/components/dev/design/design-fixtures";
import {
  designDetails,
  designInbox,
  designThread,
  isDesignState,
} from "@/components/dev/design/design-preview";
import {
  type DesignScene,
  DesignSceneRunner,
} from "@/components/dev/design/design-scenes";
import { useDesignFixtureData } from "@/components/dev/design/use-design-fixture-data";
import { FIXTURE_STATES, type FixtureState } from "@/components/dev/dev-states";
import { useFixtureSidebarData } from "@/components/dev/hooks/use-fixture-sidebar-data";
import { fixtureDraftRequests } from "@/components/dev/mail/fixture-draft-requests";
import { FIXTURE_NOW } from "@/components/dev/mail/fixtures/mail-fixture-builders";
import {
  editAct,
  editLabel,
  editOverride,
  NO_EDITS,
} from "@/components/dev/mail/fixtures/mail-fixture-edits";
import { useFixtureSenders } from "@/components/dev/mail/fixtures/mail-fixture-senders";
import {
  fixtureDetails,
  fixtureInbox,
  fixtureThread,
} from "@/components/dev/mail/fixtures/mail-fixtures";
import { useFixtureDraftActions } from "@/components/dev/mail/use-fixture-draft-actions";
import { PreviewStateNav } from "@/components/dev/preview-state-nav";
import { DESIGN_USER, PREVIEW_USER } from "@/components/dev/preview-user";
import { MailScreen } from "@/components/mail/shell/mail-screen";
import type { ComposeTarget } from "@/mail/data/mail-search";
import { useMailNavigate } from "@/mail/state/mail-navigation";
import type { MailView } from "@/mail/state/mail-view";

export function MailPreview({
  compose,
  scene,
  sendId,
  state,
  threadId,
  view,
}: {
  readonly compose: ComposeTarget | null;
  readonly scene: DesignScene | null;
  readonly sendId: OutboxId | null;
  readonly state: FixtureState;
  readonly threadId: string | null;
  readonly view: MailView;
}) {
  const navigate = useMailNavigate();
  useFixtureSenders(state === "send-as");
  useFixtureSidebarData();
  const design = isDesignState(state);
  const [edits, setEdits] = useState(NO_EDITS);
  useDesignFixtureData(state, edits);
  const drafts = useFixtureDraftActions({
    details: design ? designDetails(edits) : fixtureDetails(edits, state),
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
          undoSend: panelUndo,
        }}
        compose={compose}
        inbox={
          design
            ? designInbox(state, view, edits)
            : fixtureInbox(state, view, edits)
        }
        now={design ? DESIGN_NOW : FIXTURE_NOW}
        sendId={sendId}
        thread={
          design
            ? designThread(state, threadId, edits)
            : fixtureThread(state, threadId, edits)
        }
        threadId={threadId}
        user={design ? DESIGN_USER : PREVIEW_USER}
        view={view}
      >
        {scene === null ? null : <DesignSceneRunner scene={scene} />}
      </MailScreen>
      {design ? null : (
        <PreviewStateNav
          current={state}
          options={FIXTURE_STATES}
          to="/dev/mail"
        />
      )}
    </>
  );
}
