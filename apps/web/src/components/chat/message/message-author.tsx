import { useChatDisplay } from "@/chat/chat-display";
import { shownName } from "@/chat/preference-view";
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
  const member =
    author._tag === "Member" ? members.get(author.memberId) : undefined;
  const name =
    author._tag === "Member"
      ? shownName(member, meta.speaker.name, names)
      : meta.speaker.name;
  return (
    <>
      {author._tag === "Member" ? (
        <MemberLink className={NAME} memberId={author.memberId}>
          <MemberName memberId={author.memberId} name={name} />
        </MemberLink>
      ) : (
        <span className={NAME}>{name}</span>
      )}
      {meta.speaker.isApp ? (
        <span className="shrink-0 font-semibold text-2xs text-ink-muted tracking-[0.04em]">
          APP
        </span>
      ) : null}
    </>
  );
}
