import { Button } from "@avazal/ui/components/button";
import { cn } from "@avazal/ui/lib/utils";
import { ArrowClockwiseIcon } from "@phosphor-icons/react";
import { WorkspaceLogo } from "@/components/mail/workspace-logo";
import { SettingsRow } from "@/components/settings/settings-row";
import { useBrandRefresh } from "@/settings/use-brand-refresh";

const logoNote = (logo: string | null, domain: string | null) => {
  if (logo) {
    return "Found on your company's website.";
  }
  return domain
    ? `Refetch to look for a logo on ${domain}.`
    : "Workspaces on a company domain get its logo.";
};

export function LogoRow({
  domain,
  logo,
  manager,
  metadata,
  name,
}: {
  readonly domain: string | null;
  readonly logo: string | null;
  readonly manager: boolean;
  readonly metadata: unknown;
  readonly name: string;
}) {
  const { error, refresh, refreshing } = useBrandRefresh(domain);
  const refetchable = manager && domain !== null;
  return (
    <SettingsRow
      action={
        refetchable ? (
          <Button
            disabled={refreshing}
            onClick={refresh}
            size="mail"
            type="button"
            variant="line"
          >
            <ArrowClockwiseIcon
              className={cn("size-3.5 text-icon", refreshing && "animate-spin")}
            />
            Refetch
          </Button>
        ) : undefined
      }
      control={
        <WorkspaceLogo logo={logo} metadata={metadata} name={name} size="lg" />
      }
      description={
        <>
          {logoNote(logo, refetchable ? domain : null)}
          {error ? (
            <span className="mt-1 block text-destructive" role="alert">
              {error}
            </span>
          ) : null}
        </>
      }
      title="Logo"
    />
  );
}
