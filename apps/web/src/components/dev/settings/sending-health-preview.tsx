import {
  SENDING_HEALTH_STATES,
  type SendingHealthState,
} from "@/components/dev/dev-states";
import { fixtureQuery } from "@/components/dev/mail/fixture-query";
import { PreviewStateNav } from "@/components/dev/preview-state-nav";
import { sendingHealthFixture } from "@/components/dev/settings/sending-health-fixtures";
import { SettingsPreviewFrame } from "@/components/dev/settings/settings-preview-frame";
import { SendingHealthView } from "@/components/settings/sending-health/sending-health-view";

const NOOP = () => undefined;

export function SendingHealthPreview({
  state,
}: {
  readonly state: SendingHealthState;
}) {
  return (
    <>
      <SettingsPreviewFrame>
        <SendingHealthView
          checking={false}
          onRecheck={NOOP}
          query={fixtureQuery(state, sendingHealthFixture(state) ?? [])}
        />
      </SettingsPreviewFrame>
      <PreviewStateNav
        current={state}
        options={SENDING_HEALTH_STATES}
        to="/dev/sending-health"
      />
    </>
  );
}
