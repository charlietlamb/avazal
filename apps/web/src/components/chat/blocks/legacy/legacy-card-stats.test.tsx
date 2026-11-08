import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { LegacyCardStats } from "@/components/chat/blocks/legacy/legacy-card-stats";

test("string fields render as text and rich fields through rich text", () => {
  const html = renderToStaticMarkup(
    <LegacyCardStats
      color={null}
      fields={[
        { title: "Status", value: "Open", short: true },
        {
          title: "Owner",
          value: {
            blocks: [
              { _tag: "Section", inlines: [{ _tag: "Text", text: "Maya" }] },
            ],
          },
          short: true,
        },
      ]}
    />
  );
  expect(html).toContain('<span class="text-ink-faint">Status</span>');
  expect(html).toContain('<span class="text-ink-muted">Open</span>');
  expect(html).toContain("Owner");
  expect(html).toContain("Maya");
});
