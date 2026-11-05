import { authorProfileId } from "@/chat/app-profile";
import { useChatDisplay } from "@/chat/chat-display";
import { shownName } from "@/chat/preference-view";
import { AppTag } from "@/components/chat/app-tag";
import { useChatDirectory } from "@/components/chat/chat-context";
import { MemberLink } from "@/components/chat/member-link";
import { MemberName } from "@/components/chat/member-name";
import { useMessage } from "@/components/chat/message/message-context";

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
