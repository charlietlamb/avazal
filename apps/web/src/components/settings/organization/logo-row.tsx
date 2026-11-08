import { Button } from "@avazal/ui/components/buttons/button";
import { List } from "@avazal/ui/components/list/list";
import { cn } from "@avazal/ui/lib/utils";
import { ArrowClockwiseIcon } from "@phosphor-icons/react";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { OrganizationLogo } from "@/components/shell/account/organization-logo";
import { useBrandRefresh } from "@/settings/brand/use-brand-refresh";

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
    <List.Row>
      <List.Content>
        <List.Title>Logo</List.Title>
        <List.Description>
          {logoNote(logo, refetchable ? domain : null)}
          {error ? (
            <span className="mt-1 block text-destructive" role="alert">
              {error}
            </span>
          ) : null}
        </List.Description>
      </List.Content>
      <SettingsLane kind="control">
        <div className="flex items-center gap-2.5">
          <OrganizationLogo
            logo={logo}
            metadata={metadata}
            name={name}
            size="lg"
          />
          {refetchable ? (
            <Button
              className="gap-1.5"
              disabled={refreshing}
              onClick={refresh}
              size="mail"
              type="button"
              variant="line"
            >
              <ArrowClockwiseIcon
                className={cn("size-3.25", refreshing && "animate-spin")}
              />
              Refetch
            </Button>
          ) : null}
        </div>
      </SettingsLane>
    </List.Row>
  );
}
