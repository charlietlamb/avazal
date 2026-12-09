import { expect, test } from "bun:test";
import { renderNotice } from "../../src/render/notice";

test("a notice title from a trigger or run name is escaped, so it can't ping a channel or hide a link", () => {
  const [section] = renderNotice({
    title: "<!channel> <https://evil.example|Fix> & ship paused",
    body: "Open it to see why.",
    url: "https://www.avazal.com/w/triggers",
  }).blocks;
  expect(section).toMatchObject({
    text: {
      type: "mrkdwn",
      text: "*&lt;!channel&gt; &lt;https://evil.example|Fix&gt; &amp; ship paused*\nOpen it to see why.",
    },
  });
});
