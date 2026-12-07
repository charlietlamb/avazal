import { describe, expect, test } from "bun:test";
import { Headers } from "@effect/platform";
import { Option } from "effect";
import { senderDomain } from "../../../src/sources/generic/sender/sender-domain";

const encoder = new TextEncoder();

const delivery = (headers: Record<string, string>, body: unknown) =>
  senderDomain({
    headers: Headers.fromInput(headers),
    body: encoder.encode(
      typeof body === "string" ? body : JSON.stringify(body)
    ),
  });

const standard = {
  "webhook-id": "msg_2qL3",
  "webhook-timestamp": "1796668384",
  "webhook-signature": "v1,c2ln",
};

describe("senderDomain", () => {
  test("reads a known signature header first", () => {
    expect(
      delivery(
        {
          "stripe-signature": "t=1796668384,v1=5257a8",
          "user-agent": "Stripe/1.0 (+https://stripe.com/docs/webhooks)",
        },
        {
          object: "event",
          type: "invoice.paid",
          data: {
            object: { hosted_invoice_url: "https://invoice.stripe.com/i/1" },
          },
        }
      )
    ).toEqual(Option.some("stripe.com"));
    expect(
      delivery(
        { "x-vercel-signature": "a1b2", "content-type": "application/json" },
        { type: "deployment.succeeded", payload: { url: "autumn.vercel.app" } }
      )
    ).toEqual(Option.some("vercel.com"));
    expect(
      delivery(
        { "x-sentry-hook-resource": "issue", "sentry-hook-signature": "f00" },
        { action: "created", data: { issue: { id: "1" } } }
      )
    ).toEqual(Option.some("sentry.io"));
  });

  test("falls back to a known user agent", () => {
    expect(
      delivery(
        { ...standard, "user-agent": "GitHub-Hookshot/7c4ad3e" },
        { zen: "Design for failure." }
      )
    ).toEqual(Option.some("github.com"));
  });

  test("takes the domain a user agent links to", () => {
    expect(
      delivery(
        {
          ...standard,
          "user-agent": "Acme-Hooks/2.0 (+https://hooks.acme.co.uk/about)",
        },
        {}
      )
    ).toEqual(Option.some("acme.co.uk"));
  });

  test("finds the first useful URL in the payload, skipping CDNs and Avazal", () => {
    expect(
      delivery(
        { ...standard, "user-agent": "Svix-Webhooks/1.24" },
        {
          type: "deploy.finished",
          avatar: "https://avatars.githubusercontent.com/u/1",
          callback: "https://www.avazal.com/sources",
          data: {
            asset: "https://d1.cloudfront.net/a.png",
            html_url: "https://app.railway.app/project/9/deploys/1",
          },
        }
      )
    ).toEqual(Option.some("railway.app"));
  });

  test("ignores addresses and non-web links", () => {
    expect(
      delivery(standard, {
        host: "http://10.0.0.4:8080/hook",
        mail: "mailto:ops@acme.dev",
        ftp: "ftp://files.acme.dev/x",
      })
    ).toEqual(Option.none());
  });

  test("is none for unidentifiable deliveries", () => {
    expect(delivery(standard, { a: 1 })).toEqual(Option.none());
    expect(delivery(standard, "not json")).toEqual(Option.none());
  });
});
