import type { ExternalId } from "@avazal/schema/chat/ids";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { Link } from "@tanstack/react-router";
import { externalOrg, orgsById } from "@/chat/channels/channel-admin";
import {
  firstName,
  memberName,
  memberSpeaker,
} from "@/chat/directory/chat-directory";
import { profileSearch } from "@/chat/search/chat-search-patches";
import { IntroSection } from "@/components/chat/intros/intro-section";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { OrgBadge } from "@/components/chat/workspace/org-badge";

export function PersonIntro({ memberId }: { readonly memberId: ExternalId }) {
  const { members, orgs, workspaceName } = useChatDirectory();
  const member = members.get(memberId);
  const org = externalOrg(member, orgsById(orgs));
  return (
    <IntroSection
      actions={
        <Link
          className={buttonVariants({ size: "mail", variant: "line" })}
          search={profileSearch(memberId)}
          to="."
        >
          View profile
        </Link>
      }
      badge={org === null ? null : <OrgBadge org={org} />}
      className="pt-8 pb-4"
      media={
        <ChatAvatar size="xl" speaker={memberSpeaker(members, memberId)} />
      }
      meta={[member?.title, org?.name ?? workspaceName]
        .filter(Boolean)
        .join(" · ")}
      title={memberName(members, memberId)}
    >
      This is the start of your direct messages with{" "}
      {firstName(members, memberId)}. Only the two of you can see them.
    </IntroSection>
  );
}
