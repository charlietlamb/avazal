import { Button } from "@avazal/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { SettingsList } from "@/components/settings/settings-list";
import { useStoredValue } from "@/lib/use-stored-value";
import { missingDkimDomains } from "@/settings/health-view";
import { sendingHealthQuery } from "@/settings/settings-queries";

function DkimCard({ domain }: { readonly domain: string }) {
  const { value, store } = useStoredValue(`avazal:dkim-card:${domain}`, "1");
  if (value === "1") {
    return null;
  }
  const title = `Turn on DKIM for ${domain}`;
  return (
    <section aria-label={title}>
      <SettingsList>
        <div className="flex min-h-15 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2">
          <div className="flex min-w-0 items-start gap-2.5">
            <span
              aria-hidden="true"
              className="mt-1.75 size-1.5 shrink-0 rounded-full bg-warning"
            />
            <div className="flex min-w-0 flex-col">
              <h2 className="text-ink-secondary text-label leading-5">
                {title}
              </h2>
              <p className="text-ink-faint text-xs leading-4">
                Without it more of your mail lands in spam.
              </p>
            </div>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1">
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
        </div>
      </SettingsList>
    </section>
  );
}

export function DkimSetupCards() {
  const health = useQuery(sendingHealthQuery);
  return (
    <div className="flex flex-col gap-4 empty:hidden">
      {missingDkimDomains(health.data ?? []).map((domain) => (
        <DkimCard domain={domain} key={domain} />
      ))}
    </div>
  );
}
