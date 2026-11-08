import type { ExternalId } from "@avazal/schema/chat/ids";
import { Avatar } from "@avazal/ui/components/avatar/avatar";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { Link } from "@tanstack/react-router";
import { firstName, memberSpeaker } from "@/chat/directory/chat-directory";
import { detailsSearch } from "@/chat/search/chat-search-patches";
import { IntroSection } from "@/components/chat/intros/intro-section";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const FACES = 3;

const namesOf = (names: readonly string[]) =>
  names.length <= 1
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

export function GroupIntro({
  memberIds,
}: {
  readonly memberIds: readonly ExternalId[];
}) {
  const { me, members } = useChatDirectory();
  const others = memberIds.filter((id) => id !== me);
  return (
    <IntroSection
      actions={
        <Link
          className={buttonVariants({ size: "mail", variant: "line" })}
          search={detailsSearch("about")}
          to="."
        >
          Conversation details
        </Link>
      }
      className="pt-8 pb-4"
      media={
        <Avatar.Stack size={56}>
          {others.slice(0, FACES).map((id) => (
            <ChatAvatar
              key={id}
              size="xl"
              speaker={memberSpeaker(members, id)}
            />
          ))}
        </Avatar.Stack>
      }
      meta={`Group DM · ${others.length + 1} people`}
      title={namesOf(others.map((id) => firstName(members, id)))}
    >
      This is the start of your group DM. Everyone here sees everything posted.
    </IntroSection>
  );
}
