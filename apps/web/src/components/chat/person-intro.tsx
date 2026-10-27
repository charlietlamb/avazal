import type { ExternalId } from "@avazal/schema/chat-ids";
import { Link } from "@tanstack/react-router";
import { externalOrg, orgsById } from "@/chat/channel-admin";
import { firstName, memberName, memberSpeaker } from "@/chat/chat-directory";
import { profileSearch } from "@/chat/chat-view";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { IntroSection } from "@/components/chat/intro-section";
import { INTRO_BUTTON } from "@/components/chat/intro-styles";
import { OrgBadge } from "@/components/chat/org-badge";

export function PersonIntro({ memberId }: { readonly memberId: ExternalId }) {
  const { members, orgs, workspaceName } = useChatDirectory();
  const member = members.get(memberId);
  const org = externalOrg(member, orgsById(orgs));
  return (
    <IntroSection
      actions={
        <Link className={INTRO_BUTTON} search={profileSearch(memberId)} to=".">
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
