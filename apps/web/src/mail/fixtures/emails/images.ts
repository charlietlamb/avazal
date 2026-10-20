import type { EmailFixture } from "@/mail/fixtures/emails/email-fixture";

const BLUE_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGPQq72EFTEMLQkADvNfQY3Vk+4AAAAASUVORK5CYII=";

const BADGE_SVG = btoa(
  `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40" viewBox="0 0 120 40"><rect width="120" height="40" rx="8" fill="#1f6f4a"/><text x="60" y="25" font-family="Helvetica,Arial,sans-serif" font-size="14" fill="#ffffff" text-anchor="middle">Verified</text></svg>`
);

export const IMAGE_EMAILS: readonly EmailFixture[] = [
  {
    slug: "images-inline-cid-resolved",
    subject: "Photo from the allotment",
    from: "Hannah Oyelaran <hannah.oyelaran@gmail.example>",
    category: "images",
    html: `<div dir="ltr"><div>Hi Tom,</div><div><br></div><div>Here is the little sign Dad painted for the shed. Looks better in real life.</div><div><br></div><div><img src="${BLUE_PNG}" alt="shed sign" width="8" height="8" style="width:8px;height:8px" class="gmail-inline-img"><br></div><div><br></div><div>Come by on Saturday if you want some tomatoes.</div><div><br></div><div>Hannah</div></div>`,
    text: [
      "Hi Tom,",
      "",
      "Here is the little sign Dad painted for the shed. Looks better in real life.",
      "",
      "[image: shed sign]",
      "",
      "Come by on Saturday if you want some tomatoes.",
      "",
      "Hannah",
    ].join("\r\n"),
    expected: {
      surface: { light: "app", dark: "app" },
      present: [
        "Here is the little sign Dad painted for the shed",
        "Come by on Saturday if you want some tomatoes.",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "images-cid-unresolved",
    subject: "Screenshot of the error",
    from: "Marcus Webb <marcus.webb@outlook.example>",
    category: "images",
    html: `<html><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"></head><body dir="ltr"><div style="font-family: Calibri, Arial, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);">Hi,</div><div style="font-family: Calibri, Arial, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);"><br></div><div style="font-family: Calibri, Arial, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);">This is what I see when I open the report:</div><div style="font-family: Calibri, Arial, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);"><img src="cid:missing@x" alt="Screenshot of the error dialog" style="max-width:100%"></div><div style="font-family: Calibri, Arial, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);"><br></div><div style="font-family: Calibri, Arial, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);">Can you take a look when you get a minute?</div></body></html>`,
    text: [
      "Hi,",
      "",
      "This is what I see when I open the report:",
      "[cid:missing@x]",
      "",
      "Can you take a look when you get a minute?",
    ].join("\r\n"),
    expected: {
      surface: { light: "app", dark: "app" },
      present: [
        "This is what I see when I open the report:",
        "Can you take a look when you get a minute?",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "images-tracking-pixel-shapes",
    subject: "Your weekly digest from Fernhill",
    from: "Fernhill Digest <digest@mail.fernhill.example>",
    category: "images",
    html: `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Weekly digest</title></head><body>
<img src="https://t.example/o/a1.gif" width="1" height="1" alt="" border="0">
<img src="https://t.example/o/a2.gif" alt="" style="width:1px;height:1px;border:0">
<div style="display:none;max-height:0;overflow:hidden">Preview text: three new posts this week</div>
<img src="https://t.example/o/a3.gif" alt="" style="display:none">
<img src="https://t.example/o/a4.gif" width="0" height="0" alt="">
<p>Hello Priya,</p>
<p>Three new posts landed in the gardening group this week. The most popular one was about overwintering dahlias.</p>
<p>See you next Thursday.</p>
<img src="https://t.example/o/a5.gif" width="1" height="1" alt="" style="display:block;width:1px;height:1px">
</body></html>`,
    text: [
      "Hello Priya,",
      "",
      "Three new posts landed in the gardening group this week. The most popular one was about overwintering dahlias.",
      "",
      "See you next Thursday.",
    ].join("\r\n"),
    expected: {
      surface: { light: "app", dark: "app" },
      present: [
        "Hello Priya,",
        "overwintering dahlias",
        "See you next Thursday.",
      ],
      folded: [],
      quoted: false,
      absent: [
        "t.example/o/a1.gif",
        "t.example/o/a2.gif",
        "t.example/o/a3.gif",
        "t.example/o/a4.gif",
        "t.example/o/a5.gif",
      ],
    },
  },
  {
    slug: "images-data-svg-and-inline-svg",
    subject: "Your verification badge",
    from: "Quillon Badges <hello@quillon.example>",
    category: "images",
    html: `<div style="font-family: Arial, sans-serif; font-size: 14px">
<p>Hi Dana, your account is verified. Here is your badge:</p>
<p><img src="data:image/svg+xml;base64,${BADGE_SVG}" alt="Verified badge" width="120" height="40"></p>
<p>Or use the vector version below.</p>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="160" height="60" viewBox="0 0 160 60">
<script>alert(document.cookie)</script>
<rect width="160" height="60" rx="8" fill="#223a8a"/>
<a xlink:href="https://quillon.example/badge"><text x="80" y="35" fill="#ffffff" font-size="14" text-anchor="middle">Open profile</text></a>
</svg>
<p>Thanks for being part of Quillon.</p>
</div>`,
    text: [
      "Hi Dana, your account is verified. Here is your badge:",
      "",
      "Or use the vector version below.",
      "",
      "Thanks for being part of Quillon.",
    ].join("\r\n"),
    expected: {
      surface: { light: "app", dark: "app" },
      present: [
        "Hi Dana, your account is verified.",
        "Or use the vector version below.",
        "Thanks for being part of Quillon.",
      ],
      folded: [],
      quoted: false,
      absent: ["<script", "alert(document.cookie)"],
    },
  },
  {
    slug: "images-srcset-hero",
    subject: "The autumn collection is here",
    from: "Marlowe & Finch <news@marlowefinch.example>",
    category: "images",
    html: `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Autumn collection</title>
<style>body{margin:0;background-color:#f4efe8}.wrap{width:600px;max-width:100%;margin:0 auto;background-color:#ffffff}.hero{display:block;width:100%;height:auto}h1{font-family:Georgia,serif;font-weight:normal;color:#3a2a1c}</style></head>
<body><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4efe8"><tr><td align="center">
<table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" style="width:600px;background-color:#ffffff"><tr><td>
<img class="hero" src="https://images.example/mf/hero-600.jpg" srcset="https://images.example/mf/hero-600.jpg 1x, https://images.example/mf/hero-1200.jpg 2x" sizes="(max-width: 600px) 100vw, 600px" width="600" alt="Models in wool coats"></td></tr>
<tr><td style="padding:32px 40px"><h1>The autumn collection</h1><p style="font-family:Arial,sans-serif;font-size:16px;line-height:24px;color:#3a2a1c">Wool coats, heavy knits and boots built for puddles. Free returns until the end of November.</p>
<a href="https://marlowefinch.example/autumn" style="display:inline-block;background-color:#3a2a1c;color:#ffffff;font-family:Arial,sans-serif;padding:12px 24px;text-decoration:none">Shop the collection</a></td></tr></table>
</td></tr></table></body></html>`,
    text: [
      "The autumn collection",
      "",
      "Wool coats, heavy knits and boots built for puddles. Free returns until the end of November.",
      "",
      "Shop the collection: https://marlowefinch.example/autumn",
    ].join("\r\n"),
    expected: {
      surface: { light: "paper", dark: "paper" },
      present: [
        "The autumn collection",
        "Wool coats, heavy knits and boots built for puddles.",
        "Shop the collection",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "images-picture-element",
    subject: "New on the blog: how we mapped the coast",
    from: "Tidewater Journal <editor@tidewater.example>",
    category: "images",
    html: `<div style="font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:22px">
<p>Hi there,</p>
<picture>
<source srcset="https://images.example/tw/coast-wide.webp" media="(min-width: 600px)" type="image/webp">
<source srcset="https://images.example/tw/coast-narrow.webp" media="(max-width: 599px)" type="image/webp">
<img src="https://images.example/tw/coast.jpg" alt="Aerial view of the coastline" style="max-width:100%;height:auto">
</picture>
<p>This month we walked the whole coastline with a drone and a very patient surveyor.</p>
<p>Read the full story on the blog.</p>
</div>`,
    text: [
      "Hi there,",
      "",
      "This month we walked the whole coastline with a drone and a very patient surveyor.",
      "",
      "Read the full story on the blog.",
    ].join("\r\n"),
    expected: {
      surface: { light: "app", dark: "app" },
      present: [
        "This month we walked the whole coastline",
        "Read the full story on the blog.",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "images-remote-promo-all-remote",
    subject: "48 hours only: up to 40% off",
    from: "Brightside Outfitters <offers@brightside.example>",
    category: "images",
    html: `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd"><html xmlns="http://www.w3.org/1999/xhtml"><head><meta http-equiv="Content-Type" content="text/html; charset=UTF-8"><title>48 hours only</title>
<style type="text/css">body{margin:0;padding:0;background-color:#e9eef5}table{border-collapse:collapse}img{border:0;display:block}</style></head>
<body bgcolor="#e9eef5"><table width="100%" bgcolor="#e9eef5" cellpadding="0" cellspacing="0"><tr><td align="center">
<table width="600" cellpadding="0" cellspacing="0" bgcolor="#ffffff">
<tr><td><img src="https://images.example/bs/logo.png" width="600" height="80" alt="Brightside Outfitters"></td></tr>
<tr><td><img src="https://images.example/bs/banner.jpg" width="600" height="300" alt="48 hours only: up to 40% off"></td></tr>
<tr><td><table width="600" cellpadding="0" cellspacing="0"><tr>
<td width="300"><a href="https://brightside.example/tents"><img src="https://images.example/bs/tents.jpg" width="300" height="200" alt="Tents"></a></td>
<td width="300"><a href="https://brightside.example/boots"><img src="https://images.example/bs/boots.jpg" width="300" height="200" alt="Boots"></a></td></tr></table></td></tr>
<tr><td style="background-image:url('https://images.example/bs/pattern.png');background-color:#ffcc33;padding:24px;font-family:Arial,sans-serif;font-size:18px;text-align:center">Sale ends Sunday at midnight</td></tr>
<tr><td><img src="https://images.example/bs/footer.jpg" width="600" height="120" alt="Free shipping over $50"></td></tr>
</table></td></tr></table></body></html>`,
    text: [
      "48 hours only: up to 40% off",
      "",
      "Tents: https://brightside.example/tents",
      "Boots: https://brightside.example/boots",
      "",
      "Sale ends Sunday at midnight",
    ].join("\r\n"),
    expected: {
      surface: { light: "paper", dark: "paper" },
      present: ["Sale ends Sunday at midnight"],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "images-wider-than-column",
    subject: "Panorama from the summit",
    from: "Leo Brandt <leo.brandt@gmail.example>",
    category: "images",
    html: `<div dir="ltr"><div>Hey Sam,</div><div><br></div><div>Full-size panorama from yesterday. It is huge, sorry.</div><div><br></div><div><img src="https://images.example/leo/panorama.jpg" width="1200" height="400" alt="Panorama from the summit"><br></div><div><br></div><div>Best view I have ever had on a hike.</div><div><br></div><div>Leo</div></div>`,
    text: [
      "Hey Sam,",
      "",
      "Full-size panorama from yesterday. It is huge, sorry.",
      "",
      "[image: Panorama from the summit]",
      "",
      "Best view I have ever had on a hike.",
      "",
      "Leo",
    ].join("\r\n"),
    expected: {
      surface: { light: "paper", dark: "paper" },
      present: [
        "Full-size panorama from yesterday. It is huge, sorry.",
        "Best view I have ever had on a hike.",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
];
