import { describe, expect, test } from "bun:test";
import { linkSegments } from "@/lib/links/linkify";
import { splitMessageText } from "@/mail/email/text/message-text";
import { EMAIL_CORPUS } from "@/mail/fixtures/emails";

const PLAIN = EMAIL_CORPUS.flatMap((fixture) =>
  fixture.html === null ? [fixture] : []
);

describe("plain-text corpus", () => {
  test.each(
    PLAIN.map((fixture) => [fixture.slug, fixture] as const)
  )("%s splits into body, signature and quoted history", (_, fixture) => {
    const split = splitMessageText(fixture.text);
    expect({
      body: split.body,
      signature: split.signature,
      quoted: split.quoted !== null,
    }).toEqual({
      body: fixture.expected.body,
      signature: fixture.expected.signature,
      quoted: fixture.expected.quoted,
    });
  });

  test.each(
    PLAIN.map((fixture) => [fixture.slug, fixture] as const)
  )("%s links every URL in the body and signature", (_, fixture) => {
    const { body, signature } = splitMessageText(fixture.text);
    const links = [body, signature ?? ""].flatMap((text) =>
      linkSegments(text).flatMap((segment) =>
        segment.kind === "link" ? [segment.href] : []
      )
    );
    expect(links).toEqual([...fixture.expected.links]);
  });
});
