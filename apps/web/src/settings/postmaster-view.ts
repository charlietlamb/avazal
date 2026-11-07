import type {
  DomainHealth,
  HealthItem,
  PostmasterSetup,
} from "@avazal/schema/mail/sending/deliverability";

export interface PostmasterCopy {
  readonly action: string;
  readonly busy: string;
  readonly detail: string;
  readonly title: string;
}

export type PendingSetup = Exclude<PostmasterSetup, { _tag: "Verified" }>;

export const postmasterCopy = (setup: PendingSetup): PostmasterCopy => {
  switch (setup._tag) {
    case "NeedsPermission":
      return {
        title: "See how Gmail treats your mail",
        detail:
          "Give Avazal read access to Google Postmaster Tools for spam rate, authentication and delivery errors.",
        action: "Give access",
        busy: "Opening Google…",
      };
    case "NotRegistered":
      return {
        title: "Add this domain to Postmaster Tools",
        detail:
          "Avazal registers it and shows the record that proves you own it.",
        action: "Set up Postmaster",
        busy: "Setting up…",
      };
    case "Verifying":
      return {
        title: "Waiting for Google to verify",
        detail:
          "Add this TXT record at your DNS provider. DNS changes can take a few minutes to reach Google.",
        action: "Check now",
        busy: "Checking…",
      };
    case "Forbidden":
      return {
        title: "Ask your admin to add you in Postmaster Tools",
        detail: `Another Google account owns this domain. Your admin opens postmaster.google.com, chooses the domain, opens Manage users and adds ${setup.email}. Then check again.`,
        action: "Check again",
        busy: "Checking…",
      };
    default:
      return setup satisfies never;
  }
};

export type PostmasterRow =
  | { readonly _tag: "Setup"; readonly setup: PendingSetup }
  | { readonly _tag: "Item"; readonly item: HealthItem };

export const postmasterRow = (
  health: DomainHealth
): PostmasterRow | undefined => {
  if (health.postmaster && health.postmaster._tag !== "Verified") {
    return { _tag: "Setup", setup: health.postmaster };
  }
  const item = health.items.find((candidate) => candidate.id === "postmaster");
  return item ? { _tag: "Item", item } : undefined;
};
