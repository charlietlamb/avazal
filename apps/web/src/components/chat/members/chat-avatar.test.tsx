import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";

const speaker = {
  id: "billing",
  name: "Autumn Billing",
  isApp: true,
  imageUrl: null,
  emoji: ":unavailable_brand:",
};

test("unknown app emoji use initials instead of overflowing shortcode text", () => {
  const html = renderToStaticMarkup(<ChatAvatar size="md" speaker={speaker} />);
  expect(html).not.toContain(":unavailable_brand:");
  expect(html).toContain(">A<");
});

test("standard app emoji remain visible", () => {
  const html = renderToStaticMarkup(
    <ChatAvatar size="md" speaker={{ ...speaker, emoji: ":rocket:" }} />
  );
  expect(html).toContain("🚀");
});
