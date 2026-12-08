import { expect, test } from "bun:test";
import { linkKinds } from "../../src/sent/link-kinds";

test("link kinds name each kind of mrkdwn link once, sorted", () => {
  expect(
    linkKinds(
      [
        "<https://acme.slack.com/archives/C1/p1|Open in Slack>",
        "<https://github.com/acme/app/pull/1|PR> and <https://github.com/acme/app/pull/2>",
        "<https://linear.app/acme/issue/ENG-1|ENG-1>",
        "<mailto:a@acme.test|Mail>",
        "<https://www.avazal.com/chains/wrk_1|Open the chain>",
        "<https://example.com/x|Docs>",
      ].join("\n")
    )
  ).toEqual(["avazal", "email", "github", "linear", "other", "slack"]);
});

test("plain text, mentions and channels are not links", () => {
  expect(
    linkKinds("Hi <@U1> in <#C1|general>, see https://github.com")
  ).toEqual([]);
});

test("Gmail thread links are email", () => {
  expect(
    linkKinds("<https://mail.google.com/mail/u/0/#inbox/abc|Thread>")
  ).toEqual(["email"]);
});

test("lookalike hosts are other", () => {
  expect(linkKinds("<https://notgithub.com/x|x>")).toEqual(["other"]);
});
