import type { OrganizationSettings } from "@avazal/schema/organization";
import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import type { UseQueryResult } from "@tanstack/react-query";
import { InlineError } from "@/components/errors/inline-error";
import { DomainJoinRow } from "@/components/settings/organization/domain-join-row";

const PLACEHOLDER_SETTINGS: OrganizationSettings = {
  role: "member",
  autoJoinDomain: null,
  eligibleDomain: null,
};

function JoiningBody({
  settings,
}: {
  readonly settings: UseQueryResult<OrganizationSettings>;
}) {
  if (settings.data !== undefined) {
    return <DomainJoinRow settings={settings.data} />;
  }
  if (settings.error) {
    return (
      <li className="p-3">
        <InlineError
          error={settings.error}
          onRetry={() => settings.refetch()}
          subject="joining settings"
        />
      </li>
    );
  }
  return (
    <>
      <li className="sr-only" role="status">
        Loading joining settings
      </li>
      <SkeletonScope>
        <DomainJoinRow settings={PLACEHOLDER_SETTINGS} />
      </SkeletonScope>
    </>
  );
}

export function JoiningCard({
  settings,
}: {
  readonly settings: UseQueryResult<OrganizationSettings>;
}) {
  return (
    <SettingsFrame.Card title="Joining">
      <JoiningBody settings={settings} />
    </SettingsFrame.Card>
  );
}
