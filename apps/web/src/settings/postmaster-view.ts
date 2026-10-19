import type {
  DomainHealth,
  HealthItem,
  PostmasterSetup,
} from "@avazal/schema/deliverability";

export interface PostmasterCopy {
  readonly action: string;
  readonly busy: string;
  readonly detail: string;
  readonly title: string;
}

export const postmasterCopy = (
  setup: PostmasterSetup
): PostmasterCopy | undefined => {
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
        detail: "DNS changes can take a few minutes to reach Google.",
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
    case "Verified":
      return;
    default:
      return;
  }
};

const CARD_ONLY: ReadonlySet<PostmasterSetup["_tag"]> = new Set([
  "NeedsPermission",
  "NotRegistered",
  "Forbidden",
]);

export const visibleItems = (health: DomainHealth): readonly HealthItem[] =>
  health.postmaster && CARD_ONLY.has(health.postmaster._tag)
    ? health.items.filter((item) => item.id !== "postmaster")
    : health.items;
