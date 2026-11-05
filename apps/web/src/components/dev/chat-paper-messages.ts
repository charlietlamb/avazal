import {
  by,
  id,
  mention,
  paragraph,
  plain,
  say,
  t,
} from "@avazal/chat-fixtures/chat-board-builders";

export const paperMessages = (now: Date) => {
  const at = (day: number, hour: number, minute: number) =>
    new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + day,
      hour,
      minute
    );
  return [
    say(
      at(-1, 16, 12),
      by("U0PRIYA"),
      plain(
        "Pushed the new empty states to staging. Pins and the canvas tab both handle the not-available case now."
      )
    ),
    say(
      at(-1, 16, 13),
      by("U0PRIYA"),
      plain("Would love eyes on the copy before Thursday.")
    ),
    {
      ...say(
        at(-1, 17, 30),
        by("U0DANIEL"),
        plain(
          "Went through them, the canvas one reads well. Left two notes in the thread."
        )
      ),
      thread: {
        rootId: id((at(-1, 17, 30).getTime() / 1000).toFixed(6)),
        replyCount: 3,
        replyMemberIds: [id("U0MAYA"), id("U0PRIYA")],
        latestReplyAt: at(-1, 18, 2),
        broadcast: false,
        locked: false,
      },
    },
    say(
      at(0, 9, 41),
      by("U0MAYA"),
      plain("Morning! The Northwind pilot review moved to 2:00 PM, same link.")
    ),
    say(
      at(0, 10, 5),
      by("U0SARAH"),
      plain("Final pricing hero is up, dark and light."),
      {
        files: [640, 612].map((size, index) => ({
          id: id(`F0PAPER${index}`),
          name: `pricing-hero-${index === 0 ? "dark" : "light"}.png`,
          title: null,
          mimeType: null,
          fileType: "png",
          mode: "hosted" as const,
          size: size * 1024,
          imageSize: null,
          access: "ok" as const,
          deletedAt: null,
        })),
        reactions: [
          {
            emoji: "thumbsup",
            memberIds: [id("U0PRIYA"), id("U0MAYA"), id("U0CHARLIE")],
          },
          { emoji: "fire", memberIds: [id("U0CHARLIE")] },
        ],
      }
    ),
    say(
      at(0, 10, 12),
      by("U0DANIEL"),
      paragraph(
        mention("U0CHARLIE"),
        t(" can you sign off on the pilot brief before the review?")
      )
    ),
  ];
};
