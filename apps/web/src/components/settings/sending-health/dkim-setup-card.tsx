import { Button } from "@avazal/ui/components/button";
import { StatusPill } from "@avazal/ui/components/status-pill";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { SettingsList } from "@/components/settings/settings-list";
import { SettingsRow } from "@/components/settings/settings-row";
import { useStoredValue } from "@/lib/use-stored-value";
import { missingDkimDomains } from "@/settings/health-view";
import { sendingHealthQuery } from "@/settings/settings-queries";

function DkimCard({ domain }: { readonly domain: string }) {
  const { value, store } = useStoredValue(`avazal:dkim-card:${domain}`, "1");
  if (value === "1") {
    return null;
  }
  return (
    <section aria-label={`Set up DKIM for ${domain}`}>
      <SettingsList>
        <SettingsRow
          control={
            <div className="flex items-center gap-2">
              <Button onClick={() => store("1")} size="mail" variant="quiet">
                Not now
              </Button>
              <Button
                nativeButton={false}
                render={<Link to="/settings/sending-health" />}
                size="mail"
                variant="line"
              >
                Show me how
              </Button>
            </div>
          }
          description="Without it, Google signs your mail with its own domain, so DMARC can't vouch for you and more mail lands in spam."
          status={<StatusPill tone="error">Needs action</StatusPill>}
          title={`Turn on DKIM for ${domain}`}
        />
      </SettingsList>
    </section>
  );
}

export function DkimSetupCards() {
  const health = useQuery(sendingHealthQuery);
  return (
    <div className="flex flex-col gap-3 empty:hidden">
      {missingDkimDomains(health.data ?? []).map((domain) => (
        <DkimCard domain={domain} key={domain} />
      ))}
    </div>
  );
}
