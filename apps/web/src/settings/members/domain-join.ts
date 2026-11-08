import { permits } from "@avazal/schema/access/org-permissions";
import type { OrganizationSettings } from "@avazal/schema/organization";
import { apiErrorTag } from "@/lib/network/api";
import { brandDomain } from "@/settings/brand/brand-refresh";

export interface DomainJoinView {
  readonly checked: boolean;
  readonly description: string;
  readonly disabled: boolean;
  readonly title: string;
}

const OPEN_TITLE = (domain: string) =>
  `Anyone with an @${domain} email can join`;

const memberNote = "Only owners and admins can change this.";

export const domainJoinView = (
  settings: OrganizationSettings
): DomainJoinView => {
  const manager = permits(settings.role, { organization: ["update"] });
  const domain = brandDomain(settings);
  if (domain === null) {
    return {
      checked: false,
      disabled: true,
      title: "Let people with your work email join",
      description: manager
        ? "Your email is with a personal provider, so there's no company domain to open up. Invite people by email instead."
        : memberNote,
    };
  }
  return {
    checked: settings.autoJoinDomain !== null,
    disabled: !manager,
    title: OPEN_TITLE(domain),
    description: manager ? "Verified addresses join as members." : memberNote,
  };
};

export const domainJoinError = (error: unknown, domain: string | null) => {
  if (apiErrorTag(error) === "DomainTaken") {
    return `Another workspace already lets @${domain ?? "this domain"} join.`;
  }
  return "Couldn't save. Try again.";
};
