import type { Member } from "@avazal/schema/chat/chat";
import { isInvitable } from "@/chat/channels/channel-admin";
import { isAddableApp } from "@/chat/workspace/app-profile";

export type InviteAudience = "people" | "apps";

interface AudienceCopy {
  readonly description: string;
  readonly failed: string;
  readonly groups: boolean;
  readonly invitable: (member: Member) => boolean;
  readonly many: string;
  readonly one: string;
  readonly placeholder: string;
  readonly search: string;
  readonly title: string;
}

/* People and apps join a channel the same way in Slack; only who can be picked and the words differ. */
export const AUDIENCE: Readonly<Record<InviteAudience, AudienceCopy>> = {
  people: {
    invitable: isInvitable,
    groups: true,
    title: "Add people to",
    description: "They'll see the full history, in Slack too.",
    search: "Find people",
    placeholder: "Search by name or email",
    one: "person",
    many: "people",
    failed: "Couldn't add people",
  },
  apps: {
    invitable: isAddableApp,
    groups: false,
    title: "Add agents and apps to",
    description: "They can read and reply in this channel, in Slack too.",
    search: "Find agents and apps",
    placeholder: "Search agents and apps",
    one: "app",
    many: "apps",
    failed: "Couldn't add apps",
  },
};
