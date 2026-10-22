import type { OrganizationSettings } from "@avazal/schema/organization";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import type { UseQueryResult } from "@tanstack/react-query";
import { InlineError } from "@/components/errors/inline-error";
import { DomainJoinRow } from "@/components/settings/organization/domain-join-row";
import { SettingsCard } from "@/components/settings/settings-card";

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
      <InlineError
        className="px-4 py-3.5 leading-5"
        error={settings.error}
        onRetry={() => settings.refetch()}
        subject="joining settings"
      />
    );
  }
  return (
    <div>
      <span className="sr-only" role="status">
        Loading joining settings
      </span>
      <SkeletonScope>
        <DomainJoinRow settings={PLACEHOLDER_SETTINGS} />
      </SkeletonScope>
    </div>
  );
}

export function JoiningCard({
  settings,
}: {
  readonly settings: UseQueryResult<OrganizationSettings>;
}) {
  return (
    <SettingsCard title="Joining">
      <JoiningBody settings={settings} />
    </SettingsCard>
  );
}
