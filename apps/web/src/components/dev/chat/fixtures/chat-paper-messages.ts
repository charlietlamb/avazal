import {
  by,
  id,
  mention,
  paragraph,
  plain,
  say,
  t,
  withReplies,
} from "@avazal/fixtures/chat-board-builders";
import { huddle } from "@avazal/fixtures/chat-board-surfaces";
import { atHour } from "@/components/dev/chat/fixtures/chat-fixture-board";

const INBOX_SHOT = {
  id: id("F0INBOXV3"),
  name: "inbox-v3.png",
  title: "inbox-v3.png",
  mimeType: "image/png",
  fileType: "png",
  mode: "hosted" as const,
  size: 1_258_291,
  imageSize: { width: 1440, height: 900 },
  access: "ok" as const,
  deletedAt: null,
};

export const paperMessages = (now: Date) => {
  const at = (hour: number, minute: number) => atHour(now, 0, hour, minute);
  const signedAt = at(20, 8);
  return [
    ...withReplies(
      say(
        signedAt,
        by("U0MAYA"),
        plain("Northwind signed. The pilot page is live."),
        {
          attachments: [
            {
              _tag: "Unfurl",
              url: "https://www.notion.so/autumn/northwind-pilot",
              title: "Northwind pilot: success criteria",
              text: "Owners, dates and the three metrics we agreed on the kickoff call.",
              imageUrl: null,
              imageSize: null,
              service: "Notion",
              serviceIconUrl: null,
            },
          ],
          reactions: [
            {
              emoji: "slightly_smiling_face",
              memberIds: [id("U0DANIEL"), id("U0PRIYA")],
            },
            { emoji: "white_check_mark", memberIds: [id("U0CHARLIE")] },
          ],
        }
      ),
      [
        say(
          at(21, 2),
          by("U0DANIEL"),
          plain(
            "Pulled the three metrics into the Q4 tracker so we can see them weekly."
          ),
          { rootAt: signedAt }
        ),
        say(
          at(21, 18),
          by("U0PRIYA"),
          plain("Kickoff is Thursday at 10. Invite is out to their team."),
          { rootAt: signedAt }
        ),
        say(
          at(21, 31),
          by("U0CHARLIE"),
          plain("Great. I'll own the weekly readout."),
          {
            rootAt: signedAt,
            reactions: [
              {
                emoji: "slightly_smiling_face",
                memberIds: [id("U0MAYA"), id("U0PRIYA")],
              },
            ],
          }
        ),
      ]
    ),
    say(
      at(20, 49),
      by("U0PRIYA"),
      paragraph(
        mention("U0CHARLIE"),
        t(" new inbox layout, thoughts? Reading pane moves right at 1280.")
      ),
      { files: [INBOX_SHOT] }
    ),
    huddle(at(21, 35), "U0MAYA", ["U0MAYA", "U0DANIEL", "U0PRIYA"]),
  ];
};
