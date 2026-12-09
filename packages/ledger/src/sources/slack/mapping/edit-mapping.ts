import type { MessageCore } from "../events/slack-events";
import type { ChannelRecord } from "../events/stored-slack";
import { base, isAgentMessage, messageKey, where } from "./message-mapping";
import { type People, personFields } from "./message-people";

const fingerprint = (message: MessageCore | undefined) =>
  JSON.stringify([
    message?.text ?? "",
    message?.blocks ?? null,
    (message?.files ?? []).map((file) => file.id ?? file.name),
  ]);

export const editOf = (
  channel: ChannelRecord,
  message: MessageCore,
  previous: MessageCore | undefined,
  people: People = {},
  changedTs?: string
) => {
  const editedTs =
    message.edited?.ts ?? (isAgentMessage(message) ? changedTs : undefined);
  if (
    editedTs === undefined ||
    fingerprint(message) === fingerprint(previous)
  ) {
    return;
  }
  const editor = message.edited?.user ?? message.user;
  const mapped = base(
    channel,
    message,
    editedTs,
    { people, user: editor },
    {
      editedTs,
      editor: message.edited?.user,
      previousTs: previous?.edited?.ts,
      ...personFields(people, editor, message.bot_profile),
    }
  );
  return {
    ...mapped,
    slot: `edit:${message.ts}:${editedTs}`,
    eventKey: `${messageKey(channel.id, message.ts)}:edit:${editedTs}`,
    event: {
      ...mapped.event,
      type: "slack.message.edited",
      title: `Edited message in ${where(channel)}`,
    },
  };
};
