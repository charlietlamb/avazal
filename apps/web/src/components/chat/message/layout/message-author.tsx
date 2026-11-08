import { useChatDisplay } from "@/chat/view/chat-display";
import { shownName } from "@/chat/view/preference-view";
import { authorProfileId } from "@/chat/workspace/app-profile";
import { MemberLink } from "@/components/chat/members/member-link";
import { MemberName } from "@/components/chat/members/member-name";
import { useMessage } from "@/components/chat/message/message-context";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { AppTag } from "@/components/chat/sources/app-tag";

const NAME = "min-w-0 shrink-0 truncate font-semibold text-ink text-message";

export function MessageAuthor() {
  const { meta, state } = useMessage();
  const { members } = useChatDirectory();
  const { names } = useChatDisplay();
  const { author } = state.message;
  const profileId = authorProfileId(author, members);
  const label =
    author._tag === "Member" ? (
      <MemberName
        memberId={author.memberId}
        name={shownName(members.get(author.memberId), meta.speaker.name, names)}
      />
    ) : (
      meta.speaker.name
    );
  return (
    <>
      {profileId === null ? (
        <span className={NAME}>{label}</span>
      ) : (
        <MemberLink className={NAME} memberId={profileId}>
          {label}
        </MemberLink>
      )}
      {meta.speaker.isApp ? <AppTag /> : null}
    </>
  );
}
