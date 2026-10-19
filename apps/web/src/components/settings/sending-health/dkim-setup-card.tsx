import { Button } from "@avazal/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { missingDkimDomains } from "@/settings/health-view";
import { sendingHealthQuery } from "@/settings/settings-queries";
import { useDismissed } from "@/settings/use-dismissed";

function DkimCard({ domain }: { readonly domain: string }) {
  const { dismissed, dismiss } = useDismissed(`avazal:dkim-card:${domain}`);
  if (dismissed) {
    return null;
  }
  return (
    <section
      aria-label={`Set up DKIM for ${domain}`}
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-[10px] border border-warning-border bg-warning-surface px-4 py-3.5"
    >
      <div className="flex min-w-0 max-w-[460px] flex-col gap-0.5">
        <p className="font-medium text-[13px] text-warning-ink leading-5">
          Turn on DKIM for {domain}
        </p>
        <p className="text-warning-ink text-xs leading-4 opacity-80">
          Without it, Google signs your mail with its own domain, so DMARC can't
          vouch for you and more mail lands in spam.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Button onClick={dismiss} size="mail" variant="quiet">
          Not now
        </Button>
        <Button
          nativeButton={false}
          render={<Link to="/settings/sending-health" />}
          size="mail"
          variant="brand"
        >
          Show me how
        </Button>
      </div>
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
