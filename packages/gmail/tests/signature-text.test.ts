import { expect, test } from "bun:test";
import { signatureText } from "../src/signature-text";

test("turns a Gmail HTML signature into plain text lines", () => {
  expect(
    signatureText(
      '<div dir="ltr"><b>Olive Owner</b><br>Founder,&nbsp;Acme &amp; Co<div><a href="https://acme.example">acme.example</a></div><div><br></div><style>p{}</style>&#9742; +44&#x20;20</div>'
    )
  ).toBe("Olive Owner\nFounder, Acme & Co\nacme.example\n\n☎ +44 20");
});

test("an empty signature stays empty", () => {
  expect(signatureText("<div><br></div>")).toBe("");
});
