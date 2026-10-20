import type { EmailFixture } from "@/mail/fixtures/emails/email-fixture";

const crlf = (lines: readonly string[]) => lines.join("\r\n");

const BARCODE_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

const PAYMENT_RECEIPT = `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width">
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
<title>Receipt from Harbor Payments</title>
<style media="all" type="text/css">
body{margin:0;padding:0;background-color:#f6f9fc;-webkit-font-smoothing:antialiased;}
@media all and (max-width:640px){.container{width:100% !important;}.main{padding:0 12px !important;}}
</style>
</head>
<body style="margin:0;padding:0;background-color:#f6f9fc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
<table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color:#f6f9fc;">
<tr>
<td align="center" style="padding:32px 0;">
<table role="presentation" class="container" border="0" cellpadding="0" cellspacing="0" width="600" style="width:600px;max-width:600px;background-color:#ffffff;border-radius:8px;">
<tr>
<td height="8" style="background-color:#635bff;border-radius:8px 8px 0 0;font-size:0;line-height:0;">&nbsp;</td>
</tr>
<tr>
<td class="main" style="padding:32px 40px 8px 40px;">
<p style="margin:0 0 4px 0;font-size:14px;color:#6b7c93;">Receipt from Harbor Payments Ltd</p>
<p style="margin:0 0 4px 0;font-size:32px;font-weight:600;color:#1a2b49;">$1,240.00</p>
<p style="margin:0 0 24px 0;font-size:14px;color:#6b7c93;">Paid October 18, 2026</p>
<table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="font-size:14px;color:#3c4257;">
<tr>
<td style="padding:6px 0;color:#6b7c93;">Receipt number</td>
<td align="right" style="padding:6px 0;">2471&nbsp;&middot;&nbsp;8830</td>
</tr>
<tr>
<td style="padding:6px 0;color:#6b7c93;">Payment method</td>
<td align="right" style="padding:6px 0;">Visa &middot;&middot;&middot;&middot; 4242</td>
</tr>
</table>
</td>
</tr>
<tr>
<td style="padding:8px 40px;">
<hr style="border:none;border-top:1px solid #e6ebf1;margin:16px 0;">
<table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="font-size:14px;color:#3c4257;">
<tr>
<td style="padding:8px 0;">Studio plan &times; 10 seats</td>
<td align="right" style="padding:8px 0;">$1,100.00</td>
</tr>
<tr>
<td style="padding:8px 0;">Priority support add-on</td>
<td align="right" style="padding:8px 0;">$100.00</td>
</tr>
<tr>
<td style="padding:8px 0;">Tax (VAT 4%)</td>
<td align="right" style="padding:8px 0;">$40.00</td>
</tr>
<tr>
<td style="padding:12px 0 0 0;font-weight:600;border-top:1px solid #e6ebf1;">Amount paid</td>
<td align="right" style="padding:12px 0 0 0;font-weight:600;border-top:1px solid #e6ebf1;">$1,240.00</td>
</tr>
</table>
</td>
</tr>
<tr>
<td style="padding:16px 40px 32px 40px;font-size:13px;line-height:20px;color:#8898aa;">
Questions? Reply to this email or visit <a href="https://harborpay.example/support" style="color:#635bff;text-decoration:none;">harborpay.example/support</a>.<br>
Harbor Payments Ltd &middot; 22 Quay Street &middot; Bristol
</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>`;

const OTP_CODE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Your verification code</title>
</head>
<body style="margin:0;padding:0;background-color:#ffffff;font-family:Helvetica,Arial,sans-serif;color:#222222;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr>
<td align="center" style="padding:40px 16px;">
<table role="presentation" width="480" cellpadding="0" cellspacing="0" border="0" style="width:480px;max-width:100%;">
<tr>
<td style="font-size:20px;font-weight:bold;padding-bottom:16px;">Verify your email</td>
</tr>
<tr>
<td style="font-size:15px;line-height:24px;padding-bottom:20px;">Enter this code in the Parcelway app to finish signing in. It expires in 10 minutes.</td>
</tr>
<tr>
<td align="center" style="background-color:#f3f4f6;border-radius:8px;padding:24px;">
<span style="font-family:'SFMono-Regular',Menlo,Consolas,'Courier New',monospace;font-size:36px;font-weight:bold;letter-spacing:6px;color:#111111;">482 913</span>
</td>
</tr>
<tr>
<td style="font-size:13px;line-height:20px;color:#6b7280;padding-top:20px;">If you did not request this code, you can safely ignore this email. Someone may have typed your address by mistake.</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>`;

const MAGIC_LINK = `<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Sign in to Tidewise</title>
<style type="text/css">
body{margin:0;padding:0;background-color:#f7f7fb;}
table{border-collapse:collapse;}
</style>
</head>
<body style="margin:0;padding:0;background-color:#f7f7fb;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f7f7fb">
<tr>
<td align="center" style="padding:40px 16px;">
<table role="presentation" width="520" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="width:520px;max-width:100%;background-color:#ffffff;">
<tr>
<td style="padding:36px 40px 12px 40px;font-size:22px;font-weight:bold;color:#1f2430;">Sign in to Tidewise</td>
</tr>
<tr>
<td style="padding:0 40px 24px 40px;font-size:15px;line-height:24px;color:#4a5160;">Click the button below to sign in as <strong>amara@lowtide.example</strong>. This link works once and expires in 15 minutes.</td>
</tr>
<tr>
<td align="left" style="padding:0 40px 28px 40px;">
<!--[if mso]>
<v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="https://tidewise.example/auth/magic?token=Zk3pQ9" style="height:46px;v-text-anchor:middle;width:200px;" arcsize="14%" stroke="f" fillcolor="#5046e5">
<w:anchorlock/>
<center style="color:#ffffff;font-family:Arial,sans-serif;font-size:16px;font-weight:bold;">Sign in</center>
</v:roundrect>
<![endif]-->
<!--[if !mso]><!-->
<table role="presentation" border="0" cellspacing="0" cellpadding="0">
<tr>
<td bgcolor="#5046e5" style="border-radius:6px;">
<a href="https://tidewise.example/auth/magic?token=Zk3pQ9" target="_blank" style="display:inline-block;padding:12px 24px;font-family:Arial,sans-serif;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:6px;">Sign in</a>
</td>
</tr>
</table>
<!--<![endif]-->
</td>
</tr>
<tr>
<td style="padding:0 40px 36px 40px;font-size:13px;line-height:20px;color:#7b8190;">Button not working? Paste this link into your browser:<br><a href="https://tidewise.example/auth/magic?token=Zk3pQ9" style="color:#5046e5;word-break:break-all;">https://tidewise.example/auth/magic?token=Zk3pQ9</a></td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>`;

const GITHUB_STYLE_NOTIFICATION = `<!DOCTYPE html>
<html>
<head>
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
<title>Re: [forgeline/engine] Fix race in worker shutdown (#1873)</title>
</head>
<body>
<p>The shutdown handler reads <code>pending</code> before the lock is taken, so a late <code>enqueue</code> can slip through. Could we move the read inside the critical section?</p>
<p>Something like:</p>
<pre style="white-space:pre-wrap;">lock.acquire();
const drained = pending.splice(0);
lock.release();</pre>
<p>Also happy to pair on the regression test if useful.</p>
<p style="font-size:12px; color:#666;">--<br>
Reply to this email directly, <a href="https://forgeline.example/forgeline/engine/pull/1873#issuecomment-4410022">view it on Forgeline</a>, or <a href="https://forgeline.example/notifications/unsubscribe/AHJ2KX">unsubscribe</a>.<br>
You are receiving this because you were mentioned.<img src="https://forgeline.example/notifications/beacon/AHJ2KX.gif" alt="" width="1" height="1"></p>
</body>
</html>`;

const CALENDAR_INVITE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Invitation: Q4 roadmap review</title>
</head>
<body style="margin:0;padding:0;font-family:Roboto,Arial,sans-serif;background-color:#ffffff;">
<table role="presentation" border="0" cellspacing="0" cellpadding="0" width="100%">
<tr>
<td align="center" style="padding:24px 8px;">
<table role="presentation" border="0" cellspacing="0" cellpadding="0" width="600" style="width:600px;max-width:100%;border:1px solid #dadce0;border-radius:8px;">
<tr>
<td style="padding:24px 32px 8px 32px;font-size:22px;color:#202124;">Q4 roadmap review</td>
</tr>
<tr>
<td style="padding:0 32px 16px 32px;">
<table role="presentation" border="0" cellspacing="0" cellpadding="0" width="100%" style="font-size:14px;line-height:22px;color:#3c4043;">
<tr>
<td valign="top" width="90" style="padding:6px 0;color:#70757a;">When</td>
<td style="padding:6px 0;">Thursday Oct 22, 2026 &middot; 2:00pm &ndash; 3:00pm (GMT+1)</td>
</tr>
<tr>
<td valign="top" style="padding:6px 0;color:#70757a;">Where</td>
<td style="padding:6px 0;">Meeting room 4B (Harbour Wing)</td>
</tr>
<tr>
<td valign="top" style="padding:6px 0;color:#70757a;">Who</td>
<td style="padding:6px 0;">Dalia Okafor (organizer)<br>Rhys Ferreira<br>Mina Sato<br>you</td>
</tr>
</table>
</td>
</tr>
<tr>
<td style="padding:8px 32px 24px 32px;">
<table role="presentation" border="0" cellspacing="0" cellpadding="0">
<tr>
<td style="padding-right:8px;"><a href="https://calendar.example/rsvp?e=88&amp;r=yes" style="display:inline-block;padding:8px 20px;border:1px solid #dadce0;border-radius:4px;color:#1a73e8;font-size:14px;font-weight:bold;text-decoration:none;">Yes</a></td>
<td style="padding-right:8px;"><a href="https://calendar.example/rsvp?e=88&amp;r=maybe" style="display:inline-block;padding:8px 20px;border:1px solid #dadce0;border-radius:4px;color:#1a73e8;font-size:14px;font-weight:bold;text-decoration:none;">Maybe</a></td>
<td><a href="https://calendar.example/rsvp?e=88&amp;r=no" style="display:inline-block;padding:8px 20px;border:1px solid #dadce0;border-radius:4px;color:#1a73e8;font-size:14px;font-weight:bold;text-decoration:none;">No</a></td>
</tr>
</table>
</td>
</tr>
<tr>
<td bgcolor="#f1f3f4" style="background-color:#f1f3f4;padding:16px 32px;font-size:12px;line-height:18px;color:#70757a;">Invitation from Calendar Example. You are receiving this email because you are an invitee on this event.</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>`;

const SHIPPING_UPDATE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Your order is on its way</title>
<style>
@media only screen and (max-width:480px){.step-label{font-size:10px !important;}}
</style>
</head>
<body style="margin:0;padding:0;background-color:#f2f2f2;font-family:Helvetica,Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr>
<td align="center" style="padding:24px 8px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="width:600px;max-width:100%;background-color:#ffffff;">
<tr>
<td bgcolor="#0b6e4f" style="background-color:#0b6e4f;padding:20px 32px;font-size:18px;font-weight:bold;color:#ffffff;">Parcelwise</td>
</tr>
<tr>
<td style="padding:28px 32px 12px 32px;font-size:22px;color:#1c1c1c;">Your order is on its way</td>
</tr>
<tr>
<td style="padding:0 32px 20px 32px;font-size:15px;line-height:23px;color:#444444;">Order #PW-558204 left our Leeds depot this morning. Estimated delivery: <strong>Friday, October 23</strong>.</td>
</tr>
<tr>
<td style="padding:0 32px 24px 32px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr>
<td width="25%" height="6" bgcolor="#0b6e4f" style="background-color:#0b6e4f;font-size:0;line-height:0;">&nbsp;</td>
<td width="25%" height="6" bgcolor="#0b6e4f" style="background-color:#0b6e4f;font-size:0;line-height:0;">&nbsp;</td>
<td width="25%" height="6" bgcolor="#d9d9d9" style="background-color:#d9d9d9;font-size:0;line-height:0;">&nbsp;</td>
<td width="25%" height="6" bgcolor="#d9d9d9" style="background-color:#d9d9d9;font-size:0;line-height:0;">&nbsp;</td>
</tr>
<tr>
<td class="step-label" style="padding-top:8px;font-size:12px;color:#0b6e4f;font-weight:bold;">Ordered</td>
<td class="step-label" style="padding-top:8px;font-size:12px;color:#0b6e4f;font-weight:bold;">Shipped</td>
<td class="step-label" style="padding-top:8px;font-size:12px;color:#8a8a8a;">Out for delivery</td>
<td class="step-label" align="right" style="padding-top:8px;font-size:12px;color:#8a8a8a;">Delivered</td>
</tr>
</table>
</td>
</tr>
<tr>
<td style="padding:0 32px 32px 32px;"><a href="https://parcelwise.example/track/PW558204" style="display:inline-block;background-color:#0b6e4f;color:#ffffff;padding:12px 24px;font-size:15px;font-weight:bold;text-decoration:none;border-radius:4px;">Track your parcel</a></td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>`;

const AIRLINE_TICKET = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Your e-ticket: Lisbon to Reykjavik</title>
</head>
<body style="margin:0;padding:0;background-color:#e9eef5;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr>
<td align="center" style="padding:24px 8px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="width:600px;background-color:#ffffff;">
<tr>
<td bgcolor="#00355f" style="background-color:#00355f;padding:20px 28px;color:#ffffff;font-size:20px;font-weight:bold;">Skyfjord Airways &middot; E-ticket</td>
</tr>
<tr>
<td style="padding:24px 28px 8px 28px;font-size:13px;color:#667085;">Booking reference</td>
</tr>
<tr>
<td style="padding:0 28px 16px 28px;font-size:28px;font-weight:bold;letter-spacing:3px;color:#00355f;">QX7R2L</td>
</tr>
<tr>
<td style="padding:0 28px 16px 28px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:14px;color:#333333;">
<tr>
<td style="padding:8px 0;border-top:1px solid #dde3ea;"><strong>LIS</strong> Lisbon<br>Tue 27 Oct, 06:45</td>
<td align="center" style="padding:8px 0;border-top:1px solid #dde3ea;color:#667085;">SF 412</td>
<td align="right" style="padding:8px 0;border-top:1px solid #dde3ea;"><strong>KEF</strong> Reykjavik<br>Tue 27 Oct, 10:20</td>
</tr>
<tr>
<td style="padding:8px 0;border-top:1px solid #dde3ea;color:#667085;">Passenger</td>
<td colspan="2" align="right" style="padding:8px 0;border-top:1px solid #dde3ea;">NASCIMENTO / LARA MS</td>
</tr>
<tr>
<td style="padding:8px 0;border-top:1px solid #dde3ea;color:#667085;">Total fare</td>
<td colspan="2" align="right" style="padding:8px 0;border-top:1px solid #dde3ea;">$412.80</td>
</tr>
</table>
</td>
</tr>
<tr>
<td align="center" style="padding:8px 28px 28px 28px;">
<img src="${BARCODE_PNG}" width="240" height="60" alt="Boarding barcode" style="display:block;width:240px;height:60px;border:0;">
<div style="font-size:11px;color:#667085;padding-top:6px;">Present this code at bag drop and security</div>
</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>`;

const PASSWORD_RESET = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Reset your Kestrel password</title>
</head>
<body style="font-family:-apple-system,Helvetica,Arial,sans-serif;font-size:15px;line-height:24px;color:#1d1d1f;">
<p>Hi Sana,</p>
<p>We got a request to reset the password for your Kestrel account. Use the button below to choose a new one.</p>
<p><a href="https://kestrel.example/reset?t=7c91ab" style="display:inline-block;background-color:#0b57d0;color:#ffffff;padding:10px 20px;border-radius:6px;text-decoration:none;font-weight:600;">Reset password</a></p>
<p>This link expires in one hour. If you did not ask for a reset, nothing will change and you can ignore this email.</p>
<p>Thanks,<br>The Kestrel team</p>
</body>
</html>`;

const SECURITY_ALERT = `<!DOCTYPE html>
<html dir="ltr" lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Security alert</title>
</head>
<body dir="ltr" style="margin:0;padding:0;background-color:#ffffff;font-family:Roboto,Arial,sans-serif;">
<table role="presentation" dir="ltr" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr>
<td align="center" style="padding:24px 8px;">
<table role="presentation" dir="ltr" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:100%;border:1px solid #dadce0;border-radius:8px;">
<tr>
<td dir="ltr" align="center" style="padding:32px 32px 12px 32px;">
<table role="presentation" dir="ltr" cellpadding="0" cellspacing="0" border="0">
<tr>
<td bgcolor="#d93025" width="48" height="48" align="center" style="background-color:#d93025;border-radius:24px;color:#ffffff;font-size:26px;font-weight:bold;line-height:48px;">!</td>
</tr>
</table>
</td>
</tr>
<tr>
<td dir="ltr" align="center" style="padding:0 32px 16px 32px;font-size:24px;line-height:32px;color:#202124;">New sign-in on a Windows device</td>
</tr>
<tr>
<td dir="ltr" style="padding:0 32px 16px 32px;font-size:14px;line-height:22px;color:#3c4043;">
Your Orbit account <strong>noor@example.test</strong> was just used to sign in from a new device.<br><br>
<strong>Windows laptop</strong><br>
Manchester, United Kingdom<br>
October 20, 2026, 08:14 BST
</td>
</tr>
<tr>
<td dir="ltr" align="center" style="padding:8px 32px 28px 32px;">
<a href="https://orbit.example/security/activity" style="display:inline-block;padding:10px 24px;border-radius:4px;background-color:#1a73e8;color:#ffffff;font-size:14px;font-weight:bold;text-decoration:none;">Check activity</a>
</td>
</tr>
<tr>
<td dir="ltr" style="padding:0 32px 24px 32px;font-size:12px;line-height:18px;color:#70757a;">You received this email to let you know about important changes to your account and services.</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>`;

export const TRANSACTIONAL_EMAILS: readonly EmailFixture[] = [
  {
    slug: "transactional-payment-receipt",
    subject: "Your receipt from Harbor Payments Ltd #2471-8830",
    from: "Harbor Payments <receipts@harborpay.example>",
    category: "transactional",
    html: PAYMENT_RECEIPT,
    text: crlf([
      "Receipt from Harbor Payments Ltd",
      "$1,240.00",
      "Paid October 18, 2026",
      "",
      "Receipt number: 2471 - 8830",
      "Payment method: Visa .... 4242",
      "",
      "Studio plan x 10 seats  $1,100.00",
      "Priority support add-on  $100.00",
      "Tax (VAT 4%)  $40.00",
      "Amount paid  $1,240.00",
      "",
      "Questions? Reply to this email or visit harborpay.example/support.",
    ]),
    expected: {
      surface: { light: "paper", dark: "paper" },
      present: [
        "Receipt from Harbor Payments Ltd",
        "Paid October 18, 2026",
        "Studio plan × 10 seats",
        "Amount paid",
        "Visa ···· 4242",
      ],
      folded: [],
      quoted: false,
      absent: ["<script", "http-equiv"],
    },
  },
  {
    slug: "transactional-otp-code",
    subject: "482 913 is your Parcelway verification code",
    from: "Parcelway <no-reply@parcelway.example>",
    category: "transactional",
    html: OTP_CODE,
    text: crlf([
      "Verify your email",
      "",
      "Enter this code in the Parcelway app to finish signing in. It expires in 10 minutes.",
      "",
      "482 913",
      "",
      "If you did not request this code, you can safely ignore this email. Someone may have typed your address by mistake.",
    ]),
    expected: {
      surface: { light: "paper", dark: "paper" },
      present: [
        "Verify your email",
        "482 913",
        "It expires in 10 minutes.",
        "you can safely ignore this email",
      ],
      folded: [],
      quoted: false,
      absent: ["<script"],
    },
  },
  {
    slug: "transactional-magic-link-bulletproof-button",
    subject: "Your Tidewise sign-in link",
    from: "Tidewise <login@tidewise.example>",
    category: "transactional",
    html: MAGIC_LINK,
    text: crlf([
      "Sign in to Tidewise",
      "",
      "Click the link below to sign in as amara@lowtide.example. This link works once and expires in 15 minutes.",
      "",
      "https://tidewise.example/auth/magic?token=Zk3pQ9",
    ]),
    expected: {
      surface: { light: "paper", dark: "paper" },
      present: [
        "Sign in to Tidewise",
        "amara@lowtide.example",
        "Button not working?",
        "expires in 15 minutes",
      ],
      folded: [],
      quoted: false,
      absent: ["<script"],
    },
  },
  {
    slug: "transactional-forge-notification",
    subject: "Re: [forgeline/engine] Fix race in worker shutdown (#1873)",
    from: "Mara Lindqvist <notifications@forgeline.example>",
    category: "transactional",
    html: GITHUB_STYLE_NOTIFICATION,
    text: crlf([
      "The shutdown handler reads pending before the lock is taken, so a late enqueue can slip through. Could we move the read inside the critical section?",
      "",
      "Something like:",
      "",
      "lock.acquire();",
      "const drained = pending.splice(0);",
      "lock.release();",
      "",
      "Also happy to pair on the regression test if useful.",
      "",
      "-- ",
      "Reply to this email directly, view it on Forgeline, or unsubscribe.",
      "You are receiving this because you were mentioned.",
    ]),
    expected: {
      surface: { light: "app", dark: "app" },
      present: [
        "The shutdown handler reads",
        "Could we move the read inside the critical section?",
        "Also happy to pair on the regression test if useful.",
        "view it on Forgeline",
      ],
      folded: [],
      quoted: false,
      absent: ["<script"],
    },
  },
  {
    slug: "transactional-calendar-invite",
    subject: "Invitation: Q4 roadmap review @ Thu Oct 22, 2026 2pm - 3pm (BST)",
    from: "Dalia Okafor <dalia@calendar.example>",
    category: "transactional",
    html: CALENDAR_INVITE,
    text: crlf([
      "Q4 roadmap review",
      "",
      "When: Thursday Oct 22, 2026 2:00pm - 3:00pm (GMT+1)",
      "Where: Meeting room 4B (Harbour Wing)",
      "Who: Dalia Okafor (organizer), Rhys Ferreira, Mina Sato, you",
      "",
      "Yes: https://calendar.example/rsvp?e=88&r=yes",
      "Maybe: https://calendar.example/rsvp?e=88&r=maybe",
      "No: https://calendar.example/rsvp?e=88&r=no",
    ]),
    expected: {
      surface: { light: "paper", dark: "paper" },
      present: [
        "Q4 roadmap review",
        "Meeting room 4B (Harbour Wing)",
        "Dalia Okafor (organizer)",
        "Maybe",
      ],
      folded: [],
      quoted: false,
      absent: ["<script"],
    },
  },
  {
    slug: "transactional-shipping-tracker",
    subject: "Your order #PW-558204 is on its way",
    from: "Parcelwise <updates@parcelwise.example>",
    category: "transactional",
    html: SHIPPING_UPDATE,
    text: crlf([
      "Your order is on its way",
      "",
      "Order #PW-558204 left our Leeds depot this morning. Estimated delivery: Friday, October 23.",
      "",
      "Ordered > Shipped > Out for delivery > Delivered",
      "",
      "Track your parcel: https://parcelwise.example/track/PW558204",
    ]),
    expected: {
      surface: { light: "paper", dark: "paper" },
      present: [
        "Your order is on its way",
        "left our Leeds depot this morning",
        "Out for delivery",
        "Track your parcel",
      ],
      folded: [],
      quoted: false,
      absent: ["<script"],
    },
  },
  {
    slug: "transactional-airline-eticket",
    subject: "Your e-ticket: Lisbon to Reykjavik, QX7R2L",
    from: "Skyfjord Airways <tickets@skyfjord.example>",
    category: "transactional",
    html: AIRLINE_TICKET,
    text: crlf([
      "Skyfjord Airways - E-ticket",
      "",
      "Booking reference: QX7R2L",
      "",
      "LIS Lisbon  Tue 27 Oct, 06:45  SF 412  KEF Reykjavik  Tue 27 Oct, 10:20",
      "Passenger: NASCIMENTO / LARA MS",
      "Total fare: $412.80",
      "",
      "Present your boarding code at bag drop and security.",
    ]),
    expected: {
      surface: { light: "paper", dark: "paper" },
      present: [
        "Booking reference",
        "QX7R2L",
        "NASCIMENTO / LARA MS",
        "$412.80",
      ],
      folded: [],
      quoted: false,
      absent: ["<script"],
    },
  },
  {
    slug: "transactional-password-reset-single-button",
    subject: "Reset your Kestrel password",
    from: "Kestrel <support@kestrel.example>",
    category: "transactional",
    html: PASSWORD_RESET,
    text: crlf([
      "Hi Sana,",
      "",
      "We got a request to reset the password for your Kestrel account. Use the link below to choose a new one.",
      "",
      "https://kestrel.example/reset?t=7c91ab",
      "",
      "This link expires in one hour. If you did not ask for a reset, nothing will change and you can ignore this email.",
      "",
      "Thanks,",
      "The Kestrel team",
    ]),
    expected: {
      surface: { light: "paper", dark: "paper" },
      present: [
        "Hi Sana,",
        "Reset password",
        "This link expires in one hour.",
        "The Kestrel team",
      ],
      folded: [],
      quoted: false,
      absent: ["<script"],
    },
  },
  {
    slug: "transactional-security-alert-dir-ltr",
    subject: "Security alert: new sign-in on a Windows device",
    from: "Orbit Accounts <no-reply@orbit.example>",
    category: "transactional",
    html: SECURITY_ALERT,
    text: crlf([
      "New sign-in on a Windows device",
      "",
      "Your Orbit account noor@example.test was just used to sign in from a new device.",
      "",
      "Windows laptop",
      "Manchester, United Kingdom",
      "October 20, 2026, 08:14 BST",
      "",
      "Check activity: https://orbit.example/security/activity",
    ]),
    expected: {
      surface: { light: "paper", dark: "paper" },
      present: [
        "New sign-in on a Windows device",
        "Manchester, United Kingdom",
        "Check activity",
        "important changes to your account and services",
      ],
      folded: [],
      quoted: false,
      absent: ["<script"],
    },
  },
];
