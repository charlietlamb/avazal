import type { SenderOverride, Tab } from "@avazal/schema/mail-ai";
import { useState } from "react";
import { FIXTURE_NOW } from "@/components/dev/mail-fixture-builders";
import {
  type FixtureOverrides,
  type FixtureState,
  fixtureInbox,
  fixtureThread,
} from "@/components/dev/mail-fixtures";
import { MailPreviewToolbar } from "@/components/dev/mail-preview-toolbar";
import { MailScreen } from "@/components/mail/mail-screen";
import { useMailNavigate } from "@/mail/mail-navigation";

export function MailPreview({
  state,
  tab,
  threadId,
}: {
  readonly state: FixtureState;
  readonly tab: Tab;
  readonly threadId: string | null;
}) {
  const navigate = useMailNavigate();
  const [overrides, setOverrides] = useState<FixtureOverrides>({});
  const setOverride = (email: string, override: SenderOverride | null) => {
    setOverrides((current) => ({ ...current, [email]: override }));
    if (override?._tag === "SkipInbox") {
      navigate({ thread: undefined });
    }
  };
  return (
    <>
      <MailScreen
        actions={{
          connect: () => undefined,
          overrideFailed: false,
          overridePending: false,
          retry: () => undefined,
          setOverride: (detail, override) =>
            setOverride(detail.sender.email, override),
        }}
        inbox={fixtureInbox(state, tab, overrides)}
        now={FIXTURE_NOW}
        tab={tab}
        thread={fixtureThread(state, threadId, overrides)}
        threadId={threadId}
        userName="Charlie Lamb"
      />
      <MailPreviewToolbar state={state} />
    </>
  );
}
