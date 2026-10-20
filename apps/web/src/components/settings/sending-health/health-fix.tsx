import type { HealthFix, HealthState } from "@avazal/schema/deliverability";
import {
  Disclosure,
  DisclosureLink,
  DisclosurePanel,
} from "@avazal/ui/components/disclosure";
import { RecordTable } from "@/components/settings/record-table";

function FixBody({ fix }: { readonly fix: HealthFix }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="max-w-[520px] text-ink-body text-xs leading-5">
        {fix.summary}
      </p>
      {fix.record ? <RecordTable records={[fix.record]} /> : null}
    </div>
  );
}

export function HealthFixPanel({
  fix,
  state,
}: {
  readonly fix: HealthFix;
  readonly state: HealthState;
}) {
  if (!fix.record || state === "action") {
    return <FixBody fix={fix} />;
  }
  return (
    <Disclosure className="-mt-2 flex flex-col gap-3">
      <DisclosureLink>Show suggested record</DisclosureLink>
      <DisclosurePanel>
        <FixBody fix={fix} />
      </DisclosurePanel>
    </Disclosure>
  );
}
