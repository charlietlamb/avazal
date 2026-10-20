import type { EmailFixture } from "@/mail/fixtures/emails/email-fixture";

const crlf = (lines: readonly string[]) => lines.join("\r\n");

const MAILCHIMP_NEWSLETTER = `<!doctype html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<title>*|MC:SUBJECT|*</title>
<!--[if gte mso 15]>
<xml>
<o:OfficeDocumentSettings>
<o:AllowPNG/>
<o:PixelsPerInch>96</o:PixelsPerInch>
</o:OfficeDocumentSettings>
</xml>
<![endif]-->
<style type="text/css">
p{margin:10px 0;padding:0;}
table{border-collapse:collapse;}
h1,h2,h3,h4,h5,h6{display:block;margin:0;padding:0;}
img,a img{border:0;height:auto;outline:none;text-decoration:none;}
body,#bodyTable,#bodyCell{height:100%;margin:0;padding:0;width:100%;}
.mcnPreviewText{display:none !important;}
#outlook a{padding:0;}
img{-ms-interpolation-mode:bicubic;}
table{mso-table-lspace:0pt;mso-table-rspace:0pt;}
.ReadMsgBody{width:100%;}
.ExternalClass{width:100%;}
p,a,li,td,blockquote{mso-line-height-rule:exactly;}
a[href^=tel],a[href^=sms]{color:inherit;cursor:default;text-decoration:none;}
p,a,li,td,body,table,blockquote{-ms-text-size-adjust:100%;-webkit-text-size-adjust:100%;}
.ExternalClass,.ExternalClass p,.ExternalClass td,.ExternalClass div,.ExternalClass span,.ExternalClass font{line-height:100%;}
a[x-apple-data-detectors]{color:inherit !important;text-decoration:none !important;font-size:inherit !important;font-family:inherit !important;font-weight:inherit !important;line-height:inherit !important;}
#bodyCell{padding:10px;}
.templateContainer{max-width:600px !important;}
a.mcnButton{display:block;}
.mcnImage,.mcnRetinaImage{vertical-align:bottom;}
.mcnTextContent img{height:auto !important;}
body,#bodyTable{background-color:#f2efe9;}
#bodyCell{border-top:0;}
.templateContainer{border:0;}
h1{color:#2a2a2a;font-family:Georgia,Times,'Times New Roman',serif;font-size:30px;font-style:normal;font-weight:bold;line-height:125%;letter-spacing:normal;text-align:left;}
h2{color:#2a2a2a;font-family:Georgia,Times,'Times New Roman',serif;font-size:22px;font-style:normal;font-weight:bold;line-height:125%;letter-spacing:normal;text-align:left;}
#templateHeader{background-color:#ffffff;padding-top:12px;padding-bottom:12px;}
#templateBody{background-color:#ffffff;padding-top:9px;padding-bottom:9px;}
#templateBody .mcnTextContent,#templateBody .mcnTextContent p{color:#3b3b3b;font-family:Helvetica;font-size:16px;line-height:150%;text-align:left;}
#templateBody .mcnTextContent a{color:#b4491f;font-weight:normal;text-decoration:underline;}
#templateFooter{background-color:#f2efe9;padding-top:9px;padding-bottom:9px;}
#templateFooter .mcnTextContent,#templateFooter .mcnTextContent p{color:#6b665c;font-family:Helvetica;font-size:12px;line-height:150%;text-align:center;}
#templateFooter .mcnTextContent a{color:#6b665c;font-weight:normal;text-decoration:underline;}
@media only screen and (min-width:768px){.templateContainer{width:600px !important;}}
@media only screen and (max-width:480px){body,table,td,p,a,li,blockquote{-webkit-text-size-adjust:none !important;}}
@media only screen and (max-width:480px){body{width:100% !important;min-width:100% !important;}}
@media only screen and (max-width:480px){.mcnTextContent{padding-right:18px !important;padding-left:18px !important;}}
</style>
</head>
<body style="height:100%;margin:0;padding:0;width:100%;background-color:#f2efe9;">
<span class="mcnPreviewText" style="display:none;font-size:0px;line-height:0px;max-height:0px;max-width:0px;opacity:0;overflow:hidden;visibility:hidden;mso-hide:all;">Seven tomatoes worth planting before the frost, plus our autumn seed swap.</span>
<center>
<table align="center" border="0" cellpadding="0" cellspacing="0" height="100%" width="100%" id="bodyTable" style="border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt;-ms-text-size-adjust:100%;-webkit-text-size-adjust:100%;height:100%;margin:0;padding:0;width:100%;background-color:#f2efe9;">
<tr>
<td align="center" valign="top" id="bodyCell" style="mso-line-height-rule:exactly;height:100%;margin:0;padding:10px;width:100%;border-top:0;">
<!--[if (gte mso 9)|(IE)]>
<table align="center" border="0" cellspacing="0" cellpadding="0" width="600" style="width:600px;">
<tr>
<td align="center" valign="top" width="600" style="width:600px;">
<![endif]-->
<table border="0" cellpadding="0" cellspacing="0" width="100%" class="templateContainer" id="templateContainer" style="border-collapse:collapse;max-width:600px !important;border:0;">
<tr>
<td valign="top" id="templateHeader" style="background-color:#ffffff;padding-top:12px;padding-bottom:12px;">
<table border="0" cellpadding="0" cellspacing="0" width="100%" class="mcnImageBlock" style="min-width:100%;border-collapse:collapse;">
<tbody class="mcnImageBlockOuter">
<tr>
<td valign="top" style="padding:9px;" class="mcnImageBlockInner">
<table align="left" width="100%" border="0" cellpadding="0" cellspacing="0" class="mcnImageContentContainer" style="min-width:100%;border-collapse:collapse;">
<tbody>
<tr>
<td class="mcnImageContent" valign="top" style="padding-right:9px;padding-left:9px;padding-top:0;padding-bottom:0;text-align:center;">
<img align="center" alt="Marrow &amp; Vine" src="https://cdn.marrowvine.example/mc/logo-wordmark.png" width="196" style="max-width:196px;padding-bottom:0;display:inline !important;vertical-align:bottom;border:0;height:auto;outline:none;text-decoration:none;" class="mcnImage">
</td>
</tr>
</tbody>
</table>
</td>
</tr>
</tbody>
</table>
</td>
</tr>
<tr>
<td valign="top" id="templateBody" style="background-color:#ffffff;padding-top:9px;padding-bottom:9px;">
<table border="0" cellpadding="0" cellspacing="0" width="100%" class="mcnTextBlock" style="min-width:100%;border-collapse:collapse;">
<tbody class="mcnTextBlockOuter">
<tr>
<td valign="top" class="mcnTextBlockInner" style="padding-top:9px;">
<!--[if mso]>
<table align="left" border="0" cellspacing="0" cellpadding="0" width="100%" style="width:100%;">
<tr>
<![endif]-->
<!--[if mso]>
<td valign="top" width="600" style="width:600px;">
<![endif]-->
<table align="left" border="0" cellpadding="0" cellspacing="0" style="max-width:100%;min-width:100%;border-collapse:collapse;" width="100%" class="mcnTextContentContainer">
<tbody>
<tr>
<td valign="top" class="mcnTextContent" style="padding-top:0;padding-right:18px;padding-bottom:9px;padding-left:18px;mso-line-height-rule:exactly;word-break:break-word;color:#3b3b3b;font-family:Helvetica;font-size:16px;line-height:150%;text-align:left;">
<h1>Plant these before the frost</h1>
<p>Hello Imogen,</p>
<p>The first cold snap is about a fortnight away, which makes this the last good window for sowing. We asked our growers which varieties have <em>never</em> let them down, and the answers were surprisingly unanimous.</p>
<h2>The shortlist</h2>
<p>Start with the <strong>Black Krim</strong>, a heavy, smoky-sweet slicer that tolerates cool nights. Next, <a href="https://marrowvine.example/c/black-krim?utm_source=mailchimp&amp;utm_medium=email" target="_blank">read our full growing notes</a> for the remaining six.</p>
</td>
</tr>
</tbody>
</table>
<!--[if mso]>
</td>
<![endif]-->
<!--[if mso]>
</tr>
</table>
<![endif]-->
</td>
</tr>
</tbody>
</table>
<table border="0" cellpadding="0" cellspacing="0" width="100%" class="mcnButtonBlock" style="min-width:100%;border-collapse:collapse;">
<tbody class="mcnButtonBlockOuter">
<tr>
<td style="padding-top:0;padding-right:18px;padding-bottom:18px;padding-left:18px;" valign="top" align="center" class="mcnButtonBlockInner">
<table border="0" cellpadding="0" cellspacing="0" class="mcnButtonContentContainer" style="border-collapse:separate !important;border-radius:3px;background-color:#b4491f;">
<tbody>
<tr>
<td align="center" valign="middle" class="mcnButtonContent" style="font-family:Helvetica;font-size:16px;padding:16px;">
<a class="mcnButton" title="Join the seed swap" href="https://marrowvine.example/swap" target="_blank" style="font-weight:bold;letter-spacing:normal;line-height:100%;text-align:center;text-decoration:none;color:#ffffff;">Join the seed swap</a>
</td>
</tr>
</tbody>
</table>
</td>
</tr>
</tbody>
</table>
</td>
</tr>
<tr>
<td valign="top" id="templateFooter" style="background-color:#f2efe9;padding-top:9px;padding-bottom:9px;">
<table border="0" cellpadding="0" cellspacing="0" width="100%" class="mcnTextBlock" style="min-width:100%;border-collapse:collapse;">
<tbody class="mcnTextBlockOuter">
<tr>
<td valign="top" class="mcnTextBlockInner" style="padding-top:9px;">
<table align="left" border="0" cellpadding="0" cellspacing="0" style="max-width:100%;min-width:100%;border-collapse:collapse;" width="100%" class="mcnTextContentContainer">
<tbody>
<tr>
<td valign="top" class="mcnTextContent" style="padding-top:0;padding-right:18px;padding-bottom:9px;padding-left:18px;color:#6b665c;font-family:Helvetica;font-size:12px;line-height:150%;text-align:center;">
<em>Copyright &copy; 2026 Marrow &amp; Vine Ltd, All rights reserved.</em><br>
You are receiving this email because you signed up on our website.<br>
<br>
<strong>Our mailing address is:</strong><br>
14 Orchard Lane, Totnes, TQ9 5AA<br>
<br>
Want to change how you receive these emails?<br>
You can <a href="https://marrowvine.example/preferences?u=abc123" target="_blank">update your preferences</a> or <a href="https://marrowvine.example/unsubscribe?u=abc123" target="_blank">unsubscribe from this list</a>.
</td>
</tr>
</tbody>
</table>
</td>
</tr>
</tbody>
</table>
</td>
</tr>
</table>
<!--[if (gte mso 9)|(IE)]>
</td>
</tr>
</table>
<![endif]-->
</td>
</tr>
</table>
</center>
<img src="https://marrowvine.example/track/open.gif?u=abc123" width="1" height="1" alt="" style="display:block;border:0;">
</body>
</html>`;

const SUBSTACK_POST = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The slow collapse of the open-plan office</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Spectral:wght@400;700&display=swap">
<style type="text/css">
@import url(https://fonts.googleapis.com/css2?family=Spectral:wght@400;700&family=Inter:wght@400;600&display=swap);
body{margin:0;padding:0;background:#ffffff;-webkit-text-size-adjust:100%;}
.post-title{font-family:'Spectral',Georgia,'Times New Roman',serif;font-size:40px;line-height:1.15;font-weight:700;color:#1b1b1b;margin:0 0 12px 0;}
.subtitle{font-family:'Inter',-apple-system,Helvetica,Arial,sans-serif;font-size:19px;line-height:1.4;color:#5c5c5c;margin:0 0 24px 0;}
.body-copy p{font-family:'Spectral',Georgia,serif;font-size:19px;line-height:1.65;color:#1b1b1b;margin:0 0 20px 0;}
.byline{font-family:'Inter',Helvetica,Arial,sans-serif;font-size:14px;color:#5c5c5c;}
.cta a{font-family:'Inter',Helvetica,Arial,sans-serif;font-size:15px;font-weight:600;}
@media only screen and (max-width:620px){.post-title{font-size:32px !important;}.container{padding:0 16px !important;}}
</style>
</head>
<body style="margin:0;padding:0;background:#ffffff;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#ffffff;">What happens when a decade of cubicle-free design meets a remote-first workforce.&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background:#ffffff;">
<tr>
<td align="center" style="padding:32px 0 48px 0;">
<div class="container" style="max-width:550px;margin:0 auto;text-align:left;">
<p class="byline" style="margin:0 0 28px 0;font-family:Inter,Helvetica,Arial,sans-serif;font-size:14px;color:#5c5c5c;">
<a href="https://workbench.example/p/open-plan" style="color:#5c5c5c;text-decoration:none;">Workbench Notes</a>
</p>
<h1 class="post-title" style="font-family:Spectral,Georgia,'Times New Roman',serif;font-size:40px;line-height:1.15;font-weight:700;color:#1b1b1b;margin:0 0 12px 0;">The slow collapse of the open-plan office</h1>
<p class="subtitle" style="font-family:Inter,-apple-system,Helvetica,Arial,sans-serif;font-size:19px;line-height:1.4;color:#5c5c5c;margin:0 0 24px 0;">What a decade of cubicle-free design taught us about attention</p>
<p class="byline" style="margin:0 0 24px 0;">By Teodor Valk &middot; Oct 19</p>
<table role="presentation" border="0" cellspacing="0" cellpadding="0" class="cta" style="margin:0 0 32px 0;">
<tr>
<td style="border-radius:999px;border:1px solid #ff6719;" bgcolor="#ff6719" align="center">
<a href="https://workbench.example/app-link/post?id=1042" style="display:inline-block;padding:10px 22px;color:#ffffff;text-decoration:none;font-family:Inter,Helvetica,Arial,sans-serif;font-size:15px;font-weight:600;">READ IN APP</a>
</td>
</tr>
</table>
<div class="body-copy">
<p style="font-family:Spectral,Georgia,serif;font-size:19px;line-height:1.65;color:#1b1b1b;margin:0 0 20px 0;">In 2014 the architects promised us serendipity. Walls came down, desks were replaced with long benches, and the average office shed nearly a third of its floor area per employee.</p>
<p style="font-family:Spectral,Georgia,serif;font-size:19px;line-height:1.65;color:#1b1b1b;margin:0 0 20px 0;">What we got instead was a sea of headphones. A Harvard study found face-to-face interaction <em>fell</em> by roughly seventy percent after the move, with email volume rising to compensate.</p>
<p style="font-family:Spectral,Georgia,serif;font-size:19px;line-height:1.65;color:#1b1b1b;margin:0 0 20px 0;">Here is what the better teams do now, and why it looks suspiciously like the offices we abandoned.</p>
</div>
<hr style="border:none;border-top:1px solid #e6e6e6;margin:32px 0;">
<p style="font-family:Inter,Helvetica,Arial,sans-serif;font-size:13px;line-height:1.5;color:#8a8a8a;margin:0;">You are receiving this because you subscribed to Workbench Notes. <a href="https://workbench.example/account/unsubscribe" style="color:#8a8a8a;">Unsubscribe</a></p>
</div>
</td>
</tr>
</table>
</body>
</html>`;

const RESPONSIVE_DARK_NEWSLETTER = `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>The Ledger, issue 212</title>
<style type="text/css">
:root{color-scheme:light dark;supported-color-schemes:light dark;}
body{margin:0;padding:0;width:100% !important;background-color:#f6f7f9;}
table{border-collapse:collapse;}
img{border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic;}
.wrapper{width:600px;}
.card{background-color:#ffffff;}
.headline{color:#111827;font-family:Arial,Helvetica,sans-serif;font-size:26px;line-height:32px;font-weight:bold;}
.copy{color:#374151;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;}
.stat{color:#0f766e;font-family:Arial,Helvetica,sans-serif;font-size:34px;font-weight:bold;}
@media only screen and (max-width:600px){
.wrapper{width:100% !important;}
.stack{display:block !important;width:100% !important;}
.headline{font-size:22px !important;line-height:28px !important;}
.px{padding-left:16px !important;padding-right:16px !important;}
}
@media (prefers-color-scheme: dark){
body,.bg{background-color:#0b0f14 !important;}
.card{background-color:#151b23 !important;}
.headline{color:#f3f4f6 !important;}
.copy{color:#c9d1d9 !important;}
.stat{color:#5eead4 !important;}
.logo-light{display:none !important;}
.logo-dark{display:block !important;}
}
[data-ogsc] .card{background-color:#151b23 !important;}
[data-ogsc] .headline{color:#f3f4f6 !important;}
[data-ogsc] .copy{color:#c9d1d9 !important;}
[data-ogsb] body,[data-ogsb] .bg{background-color:#0b0f14 !important;}
</style>
</head>
<body class="bg" style="margin:0;padding:0;background-color:#f6f7f9;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="bg" style="background-color:#f6f7f9;">
<tr>
<td align="center" style="padding:24px 12px;">
<table role="presentation" class="wrapper" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;">
<tr>
<td class="card px" style="background-color:#ffffff;padding:32px 40px;border-radius:8px;">
<img class="logo-light" src="https://img.theledger.example/logo-dark-ink.png" width="140" height="32" alt="The Ledger" style="display:block;">
<img class="logo-dark" src="https://img.theledger.example/logo-light-ink.png" width="140" height="32" alt="The Ledger" style="display:none;">
<p class="copy" style="margin:24px 0 4px 0;color:#6b7280;font-family:Arial,Helvetica,sans-serif;font-size:13px;">Issue 212 &bull; Tuesday</p>
<h1 class="headline" style="margin:0 0 16px 0;color:#111827;font-family:Arial,Helvetica,sans-serif;font-size:26px;line-height:32px;">Small banks quietly won the deposit race</h1>
<p class="copy" style="margin:0 0 20px 0;color:#374151;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;">Regional lenders gained deposit share for the third straight quarter as savers chased rates that the big five declined to match.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr>
<td class="stack" width="50%" valign="top" style="padding:8px 0;">
<div class="stat" style="color:#0f766e;font-family:Arial,Helvetica,sans-serif;font-size:34px;font-weight:bold;">+4.2%</div>
<div class="copy" style="color:#374151;font-family:Arial,Helvetica,sans-serif;font-size:14px;">Regional deposit growth</div>
</td>
<td class="stack" width="50%" valign="top" style="padding:8px 0;">
<div class="stat" style="color:#0f766e;font-family:Arial,Helvetica,sans-serif;font-size:34px;font-weight:bold;">-0.8%</div>
<div class="copy" style="color:#374151;font-family:Arial,Helvetica,sans-serif;font-size:14px;">Large-bank deposit change</div>
</td>
</tr>
</table>
<p class="copy" style="margin:20px 0 0 0;color:#374151;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;"><a href="https://theledger.example/issues/212" style="color:#0f766e;">Read the full analysis</a></p>
</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>`;

const COLOR_SCHEME_META_ONLY = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>Autumn trail report</title>
<style>
body{margin:0;padding:0;}
.shell{width:100%;max-width:600px;margin:0 auto;}
</style>
</head>
<body style="margin:0;padding:0;font-family:Helvetica,Arial,sans-serif;">
<table role="presentation" class="shell" width="600" align="center" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:100%;">
<tr>
<td style="padding:28px 24px 8px 24px;">
<h1 style="margin:0 0 8px 0;font-size:24px;line-height:30px;">Trail report: Hollow Ridge loop</h1>
<p style="margin:0 0 16px 0;font-size:15px;line-height:22px;">Conditions are crisp and dry. Leaves are at peak colour between the second and fourth junctions.</p>
</td>
</tr>
<tr>
<td style="padding:0 24px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
<tr>
<td style="padding:10px 0;border-bottom:1px solid #8884;font-size:15px;">Distance</td>
<td align="right" style="padding:10px 0;border-bottom:1px solid #8884;font-size:15px;">11.4 km</td>
</tr>
<tr>
<td style="padding:10px 0;border-bottom:1px solid #8884;font-size:15px;">Elevation gain</td>
<td align="right" style="padding:10px 0;border-bottom:1px solid #8884;font-size:15px;">640 m</td>
</tr>
<tr>
<td style="padding:10px 0;font-size:15px;">Surface</td>
<td align="right" style="padding:10px 0;font-size:15px;">Packed dirt, some roots</td>
</tr>
</table>
</td>
</tr>
<tr>
<td style="padding:20px 24px 32px 24px;font-size:12px;line-height:18px;">
Sent by Hollow Ridge Trail Society. <a href="https://hollowridge.example/unsubscribe">Unsubscribe</a>
</td>
</tr>
</table>
</body>
</html>`;

const FULL_BLEED_BACKGROUND = `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Your October statement is ready</title>
<style type="text/css">
body{margin:0;padding:0;}
table,td{border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt;}
img{border:0;display:block;}
</style>
</head>
<body bgcolor="#f4f4f7" style="margin:0;padding:0;background-color:#f4f4f7;">
<table width="100%" border="0" cellspacing="0" cellpadding="0" bgcolor="#f4f4f7">
<tr>
<td align="center" bgcolor="#f4f4f7" style="padding:30px 10px;">
<table width="560" border="0" cellspacing="0" cellpadding="0" bgcolor="#ffffff" style="background-color:#ffffff;border:1px solid #e3e3ea;">
<tr>
<td bgcolor="#22335c" style="background-color:#22335c;padding:22px 30px;color:#ffffff;font-family:Verdana,Geneva,sans-serif;font-size:20px;font-weight:bold;">Northfield Credit Union</td>
</tr>
<tr>
<td style="padding:30px;font-family:Verdana,Geneva,sans-serif;font-size:14px;line-height:22px;color:#333333;">
<p style="margin:0 0 14px 0;">Hello Priya,</p>
<p style="margin:0 0 14px 0;">Your statement for October 2026 is now available in online banking. Your closing balance was <strong>$8,412.37</strong>.</p>
<table width="100%" border="0" cellspacing="0" cellpadding="8" bgcolor="#eef1f8">
<tr><td style="font-family:Verdana,Geneva,sans-serif;font-size:13px;color:#22335c;">Payments received</td><td align="right" style="font-family:Verdana,Geneva,sans-serif;font-size:13px;color:#22335c;">$3,150.00</td></tr>
<tr><td style="font-family:Verdana,Geneva,sans-serif;font-size:13px;color:#22335c;">Fees charged</td><td align="right" style="font-family:Verdana,Geneva,sans-serif;font-size:13px;color:#22335c;">$0.00</td></tr>
</table>
<p style="margin:18px 0 0 0;"><a href="https://northfield-cu.example/statements/2026-10" style="color:#22335c;">View statement</a></p>
</td>
</tr>
<tr>
<td bgcolor="#e9e9f0" style="background-color:#e9e9f0;padding:16px 30px;font-family:Verdana,Geneva,sans-serif;font-size:11px;color:#6a6a7c;">Northfield Credit Union is insured by the fictional Deposit Guarantee Board.</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>`;

const DARK_DESIGNED_NEWSLETTER = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Night Shift, volume 9</title>
<style>
body{margin:0;padding:0;background-color:#000000;}
a{color:#ffd166;}
</style>
</head>
<body bgcolor="#000000" style="margin:0;padding:0;background-color:#000000;color:#ffffff;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#000000" style="background-color:#000000;">
<tr>
<td align="center" style="padding:40px 16px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:100%;">
<tr>
<td style="font-family:'Courier New',Courier,monospace;font-size:12px;letter-spacing:4px;color:#ffd166;padding-bottom:24px;">NIGHT SHIFT / VOL. 9</td>
</tr>
<tr>
<td style="font-family:Helvetica,Arial,sans-serif;font-size:36px;line-height:42px;font-weight:bold;color:#ffffff;padding-bottom:20px;">Cities are quietest at 4:12 a.m.</td>
</tr>
<tr>
<td style="font-family:Helvetica,Arial,sans-serif;font-size:17px;line-height:26px;color:#e5e5e5;padding-bottom:28px;">We spent a month with the people who work while everyone else sleeps: bakers, bus mechanics, air-traffic assistants. Here is what they notice that the rest of us miss.</td>
</tr>
<tr>
<td style="border-top:1px solid #333333;padding-top:20px;font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:24px;color:#bdbdbd;">Next issue lands in two weeks. <a href="https://nightshift.example/archive" style="color:#ffd166;">Browse the archive</a> or <a href="https://nightshift.example/unsub" style="color:#ffd166;">unsubscribe</a>.</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>`;

const PRODUCT_LAUNCH_BACKGROUND_IMAGE = `<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Meet Lumen Desk Lamp</title>
<!--[if gte mso 9]>
<xml><o:OfficeDocumentSettings><o:AllowPNG/><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml>
<![endif]-->
<style type="text/css">
body{margin:0;padding:0;background-color:#101820;}
table{border-collapse:collapse;}
.hero-text{font-family:Georgia,serif;}
@media only screen and (max-width:620px){.hero-cell{height:320px !important;}}
</style>
</head>
<body style="margin:0;padding:0;background-color:#101820;">
<table width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#101820">
<tr>
<td align="center">
<table width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:100%;">
<tr>
<td class="hero-cell" background="https://cdn.lumen.example/launch/hero-desk.jpg" bgcolor="#2b3a4a" width="600" height="380" valign="middle" style="background-image:url('https://cdn.lumen.example/launch/hero-desk.jpg');background-size:cover;background-position:center;background-color:#2b3a4a;height:380px;">
<!--[if gte mso 9]>
<v:rect xmlns:v="urn:schemas-microsoft-com:vml" fill="true" stroke="false" style="width:600px;height:380px;">
<v:fill type="frame" src="https://cdn.lumen.example/launch/hero-desk.jpg" color="#2b3a4a">
</v:fill>
<v:textbox inset="0,0,0,0">
<![endif]-->
<div>
<table width="100%" cellpadding="0" cellspacing="0" border="0">
<tr>
<td align="center" style="padding:40px;">
<h1 class="hero-text" style="margin:0 0 12px 0;font-family:Georgia,serif;font-size:42px;line-height:48px;color:#ffffff;">Meet Lumen</h1>
<p style="margin:0 0 24px 0;font-family:Helvetica,Arial,sans-serif;font-size:18px;line-height:26px;color:#f1f1f1;">The desk lamp that follows the sun.</p>
<a href="https://lumen.example/launch" style="display:inline-block;background-color:#f4b942;color:#101820;font-family:Helvetica,Arial,sans-serif;font-size:16px;font-weight:bold;text-decoration:none;padding:14px 28px;border-radius:4px;">Pre-order for $129.00</a>
</td>
</tr>
</table>
</div>
<!--[if gte mso 9]>
</v:textbox>
</v:rect>
<![endif]-->
</td>
</tr>
<tr>
<td bgcolor="#ffffff" style="background-color:#ffffff;padding:28px 32px;font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:23px;color:#333333;">
Lumen adjusts colour temperature from 2200K to 6500K across the day, so your evenings stay warm and your mornings stay sharp. Ships in November.
</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>`;

const MJML_EMAIL = `<!doctype html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<title>Your team digest</title>
<!--[if !mso]><!-->
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<!--<![endif]-->
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style type="text/css">
#outlook a{padding:0;}
body{margin:0;padding:0;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}
table,td{border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt;}
img{border:0;height:auto;line-height:100%;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic;}
p{display:block;margin:13px 0;}
</style>
<!--[if mso]>
<noscript>
<xml>
<o:OfficeDocumentSettings>
<o:AllowPNG/>
<o:PixelsPerInch>96</o:PixelsPerInch>
</o:OfficeDocumentSettings>
</xml>
</noscript>
<![endif]-->
<!--[if lte mso 11]>
<style type="text/css">
.mj-outlook-group-fix{width:100% !important;}
</style>
<![endif]-->
<style type="text/css">
@media only screen and (min-width:480px){
.mj-column-per-100{width:100% !important;max-width:100%;}
.mj-column-per-50{width:50% !important;max-width:50%;}
}
</style>
<style media="screen and (min-width:480px)">
.moz-text-html .mj-column-per-100{width:100% !important;max-width:100%;}
.moz-text-html .mj-column-per-50{width:50% !important;max-width:50%;}
</style>
<style type="text/css">
.mj-outlook-group-fix{width:100%;}
</style>
</head>
<body style="word-spacing:normal;background-color:#e8edf3;">
<div style="background-color:#e8edf3;">
<!--[if mso | IE]>
<table align="center" border="0" cellpadding="0" cellspacing="0" class="" role="presentation" style="width:600px;" width="600" bgcolor="#ffffff">
<tr>
<td style="line-height:0px;font-size:0px;mso-line-height-rule:exactly;">
<![endif]-->
<div style="background:#ffffff;background-color:#ffffff;margin:0px auto;max-width:600px;">
<table align="center" border="0" cellpadding="0" cellspacing="0" role="presentation" style="background:#ffffff;background-color:#ffffff;width:100%;">
<tbody>
<tr>
<td style="direction:ltr;font-size:0px;padding:20px 0;text-align:center;">
<!--[if mso | IE]>
<table role="presentation" border="0" cellpadding="0" cellspacing="0">
<tr>
<td class="" style="vertical-align:top;width:600px;">
<![endif]-->
<div class="mj-column-per-100 mj-outlook-group-fix" style="font-size:0px;text-align:left;direction:ltr;display:inline-block;vertical-align:top;width:100%;">
<table border="0" cellpadding="0" cellspacing="0" role="presentation" style="vertical-align:top;" width="100%">
<tbody>
<tr>
<td align="left" style="font-size:0px;padding:10px 25px;word-break:break-word;">
<div style="font-family:Helvetica,Arial,sans-serif;font-size:22px;font-weight:bold;line-height:1;text-align:left;color:#1d3557;">Your team digest</div>
</td>
</tr>
<tr>
<td align="left" style="font-size:0px;padding:10px 25px;word-break:break-word;">
<div style="font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:24px;text-align:left;color:#333333;">Five pull requests merged and two reviews are waiting on you this week.</div>
</td>
</tr>
<tr>
<td align="center" vertical-align="middle" style="font-size:0px;padding:10px 25px;word-break:break-word;">
<table border="0" cellpadding="0" cellspacing="0" role="presentation" style="border-collapse:separate;line-height:100%;">
<tbody>
<tr>
<td align="center" bgcolor="#1d3557" role="presentation" style="border:none;border-radius:3px;cursor:auto;mso-padding-alt:10px 25px;background:#1d3557;" valign="middle">
<a href="https://codeline.example/digest/week-42" style="display:inline-block;background:#1d3557;color:#ffffff;font-family:Helvetica,Arial,sans-serif;font-size:14px;font-weight:normal;line-height:120%;margin:0;text-decoration:none;text-transform:none;padding:10px 25px;mso-padding-alt:0px;border-radius:3px;" target="_blank">Open the review queue</a>
</td>
</tr>
</tbody>
</table>
</td>
</tr>
</tbody>
</table>
</div>
<!--[if mso | IE]>
</td>
</tr>
</table>
<![endif]-->
</td>
</tr>
</tbody>
</table>
</div>
<!--[if mso | IE]>
</td>
</tr>
</table>
<![endif]-->
</div>
</body>
</html>`;

const TWO_COLUMN_INLINE_BLOCK = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Two picks for the weekend</title>
<style>
body{margin:0;padding:0;background:#faf7f2;}
.col{display:inline-block;width:300px;vertical-align:top;}
@media only screen and (max-width:620px){.col{display:block !important;width:100% !important;max-width:100% !important;}}
</style>
</head>
<body style="margin:0;padding:0;background:#faf7f2;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr>
<td align="center" style="padding:20px 0;">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<div style="max-width:600px;margin:0 auto;background:#ffffff;font-size:0;text-align:center;">
<div style="padding:24px;font-family:Georgia,serif;font-size:24px;text-align:left;color:#3a2e22;">Two picks for the weekend</div>
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0"><tr><td width="300" valign="top"><![endif]-->
<div class="col" style="display:inline-block;width:300px;max-width:300px;vertical-align:top;font-size:15px;text-align:left;">
<div style="padding:16px 24px;font-family:Helvetica,Arial,sans-serif;line-height:22px;color:#444444;">
<img src="https://img.weekender.example/picks/market.jpg" width="252" alt="Saturday market" style="display:block;width:100%;height:auto;border:0;">
<h2 style="margin:12px 0 4px 0;font-size:18px;color:#3a2e22;">Riverside Saturday Market</h2>
<p style="margin:0;">Forty stalls, a cider tent and a brass band from ten.</p>
</div>
</div>
<!--[if mso]></td><td width="300" valign="top"><![endif]-->
<div class="col" style="display:inline-block;width:300px;max-width:300px;vertical-align:top;font-size:15px;text-align:left;">
<div style="padding:16px 24px;font-family:Helvetica,Arial,sans-serif;line-height:22px;color:#444444;">
<img src="https://img.weekender.example/picks/pool.jpg" width="252" alt="Lido" style="display:block;width:100%;height:auto;border:0;">
<h2 style="margin:12px 0 4px 0;font-size:18px;color:#3a2e22;">Open-air Lido swim</h2>
<p style="margin:0;">Last weekend before the pool closes for winter.</p>
</div>
</div>
<!--[if mso]></td></tr></table><![endif]-->
</div>
<!--[if mso]></td></tr></table><![endif]-->
</td>
</tr>
</table>
</body>
</html>`;

const WIDE_800_TABLE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Quarterly price list</title>
</head>
<body style="margin:0;padding:16px;background-color:#eef1f4;font-family:Arial,Helvetica,sans-serif;">
<table width="800" cellpadding="0" cellspacing="0" border="0" style="width:800px;background-color:#ffffff;border:1px solid #cfd6dd;">
<tr>
<td colspan="6" bgcolor="#14532d" style="background-color:#14532d;color:#ffffff;padding:16px 20px;font-size:20px;font-weight:bold;">Quarterly wholesale price list</td>
</tr>
<tr bgcolor="#e8f0e9" style="background-color:#e8f0e9;">
<th align="left" style="padding:10px 12px;font-size:13px;">SKU</th>
<th align="left" style="padding:10px 12px;font-size:13px;">Description</th>
<th align="right" style="padding:10px 12px;font-size:13px;">Q3</th>
<th align="right" style="padding:10px 12px;font-size:13px;">Q4</th>
<th align="right" style="padding:10px 12px;font-size:13px;">Change</th>
<th align="left" style="padding:10px 12px;font-size:13px;">Availability</th>
</tr>
<tr>
<td style="padding:10px 12px;font-size:13px;border-top:1px solid #e1e5ea;">WH-2201</td>
<td style="padding:10px 12px;font-size:13px;border-top:1px solid #e1e5ea;">Oak plank, 2.4 m, kiln dried</td>
<td align="right" style="padding:10px 12px;font-size:13px;border-top:1px solid #e1e5ea;">$1,180.00</td>
<td align="right" style="padding:10px 12px;font-size:13px;border-top:1px solid #e1e5ea;">$1,240.00</td>
<td align="right" style="padding:10px 12px;font-size:13px;border-top:1px solid #e1e5ea;">+5.1%</td>
<td style="padding:10px 12px;font-size:13px;border-top:1px solid #e1e5ea;">In stock</td>
</tr>
<tr>
<td style="padding:10px 12px;font-size:13px;border-top:1px solid #e1e5ea;">WH-2208</td>
<td style="padding:10px 12px;font-size:13px;border-top:1px solid #e1e5ea;">Birch ply, 18 mm, 8x4 sheet</td>
<td align="right" style="padding:10px 12px;font-size:13px;border-top:1px solid #e1e5ea;">$74.50</td>
<td align="right" style="padding:10px 12px;font-size:13px;border-top:1px solid #e1e5ea;">$71.00</td>
<td align="right" style="padding:10px 12px;font-size:13px;border-top:1px solid #e1e5ea;">-4.7%</td>
<td style="padding:10px 12px;font-size:13px;border-top:1px solid #e1e5ea;">Ships in 5 days</td>
</tr>
<tr>
<td colspan="6" bgcolor="#f6f7f9" style="background-color:#f6f7f9;padding:14px 20px;font-size:12px;color:#5b6570;">Prices exclude delivery. Contact sales@timberco.example for volume terms.</td>
</tr>
</table>
</body>
</html>`;

const HIDDEN_VIEW_IN_BROWSER = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Field Notes no. 77</title>
<style>
.hide-on-desktop{display:none !important;mso-hide:all;}
body{margin:0;padding:0;background-color:#ececec;}
</style>
</head>
<body style="margin:0;padding:0;background-color:#ececec;">
<div class="hide-on-desktop" style="display:none;font-size:0;max-height:0;line-height:0;mso-hide:all;">Preview: the heron returns to the lower marsh.</div>
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">
<a href="https://fieldnotes.example/web/77">Having trouble reading? Open the secret-web-version-link in your browser.</a>
</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ececec">
<tr>
<td align="center" style="padding:24px 10px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="width:600px;max-width:100%;background-color:#ffffff;">
<tr>
<td style="padding:32px;font-family:Georgia,serif;font-size:17px;line-height:27px;color:#222222;">
<h1 style="margin:0 0 16px 0;font-size:28px;line-height:34px;">Field Notes no. 77</h1>
<p style="margin:0 0 14px 0;">The heron is back on the lower marsh after a three-week absence, standing motionless where the reed bed meets the channel.</p>
<p style="margin:0 0 14px 0;">Water levels are down eleven centimetres on last month, and the first redwings have arrived from the north.</p>
<div style="mso-hide:all;display:none;">Outlook-only block: this text is hidden from every client that honours display:none.</div>
<p style="margin:0;font-size:13px;color:#777777;"><a href="https://fieldnotes.example/unsubscribe" style="color:#777777;">Unsubscribe</a></p>
</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>`;

export const DESIGNED_EMAILS: readonly EmailFixture[] = [
  {
    slug: "designed-mailchimp-newsletter",
    subject: "Plant these before the frost",
    from: "Marrow & Vine <hello@marrowvine.example>",
    category: "designed",
    html: MAILCHIMP_NEWSLETTER,
    text: crlf([
      "Plant these before the frost",
      "",
      "Hello Imogen,",
      "",
      "The first cold snap is about a fortnight away, which makes this the last good window for sowing. We asked our growers which varieties have never let them down, and the answers were surprisingly unanimous.",
      "",
      "The shortlist",
      "",
      "Start with the Black Krim, a heavy, smoky-sweet slicer that tolerates cool nights. Next, read our full growing notes for the remaining six.",
      "https://marrowvine.example/c/black-krim",
      "",
      "Join the seed swap: https://marrowvine.example/swap",
      "",
      "Copyright (C) 2026 Marrow & Vine Ltd, All rights reserved.",
      "You are receiving this email because you signed up on our website.",
      "",
      "Unsubscribe: https://marrowvine.example/unsubscribe?u=abc123",
    ]),
    expected: {
      surface: { light: "paper", dark: "paper" },
      present: [
        "Plant these before the frost",
        "Hello Imogen,",
        "Join the seed swap",
        "unsubscribe from this list",
      ],
      folded: [],
      quoted: false,
      absent: ["<script", "http-equiv"],
    },
  },
  {
    slug: "designed-substack-post",
    subject: "The slow collapse of the open-plan office",
    from: "Workbench Notes <newsletter@workbench.example>",
    category: "designed",
    html: SUBSTACK_POST,
    text: crlf([
      "The slow collapse of the open-plan office",
      "What a decade of cubicle-free design taught us about attention",
      "",
      "By Teodor Valk - Oct 19",
      "",
      "READ IN APP: https://workbench.example/app-link/post?id=1042",
      "",
      "In 2014 the architects promised us serendipity. Walls came down, desks were replaced with long benches, and the average office shed nearly a third of its floor area per employee.",
      "",
      "What we got instead was a sea of headphones. A Harvard study found face-to-face interaction fell by roughly seventy percent after the move, with email volume rising to compensate.",
      "",
      "Unsubscribe: https://workbench.example/account/unsubscribe",
    ]),
    expected: {
      surface: { light: "paper", dark: "paper" },
      present: [
        "The slow collapse of the open-plan office",
        "READ IN APP",
        "In 2014 the architects promised us serendipity.",
        "By Teodor Valk",
      ],
      folded: [],
      quoted: false,
      absent: ["<link", "@import", "fonts.googleapis.com"],
    },
  },
  {
    slug: "designed-responsive-dark-media-query",
    subject: "Small banks quietly won the deposit race",
    from: "The Ledger <editor@theledger.example>",
    category: "designed",
    html: RESPONSIVE_DARK_NEWSLETTER,
    text: crlf([
      "THE LEDGER - Issue 212",
      "",
      "Small banks quietly won the deposit race",
      "",
      "Regional lenders gained deposit share for the third straight quarter as savers chased rates that the big five declined to match.",
      "",
      "+4.2%  Regional deposit growth",
      "-0.8%  Large-bank deposit change",
      "",
      "Read the full analysis: https://theledger.example/issues/212",
    ]),
    expected: {
      surface: { light: "paper", dark: "native" },
      present: [
        "Small banks quietly won the deposit race",
        "Regional deposit growth",
        "Large-bank deposit change",
        "Read the full analysis",
      ],
      folded: [],
      quoted: false,
      absent: ["<script"],
    },
  },
  {
    slug: "designed-color-scheme-meta-only",
    subject: "Trail report: Hollow Ridge loop",
    from: "Hollow Ridge Trail Society <reports@hollowridge.example>",
    category: "designed",
    html: COLOR_SCHEME_META_ONLY,
    text: crlf([
      "Trail report: Hollow Ridge loop",
      "",
      "Conditions are crisp and dry. Leaves are at peak colour between the second and fourth junctions.",
      "",
      "Distance: 11.4 km",
      "Elevation gain: 640 m",
      "Surface: Packed dirt, some roots",
      "",
      "Unsubscribe: https://hollowridge.example/unsubscribe",
    ]),
    expected: {
      surface: { light: "paper", dark: "native" },
      present: [
        "Trail report: Hollow Ridge loop",
        "Conditions are crisp and dry.",
        "Elevation gain",
        "Packed dirt, some roots",
      ],
      folded: [],
      quoted: false,
      absent: ["<script"],
    },
  },
  {
    slug: "designed-full-bleed-bgcolor",
    subject: "Your October statement is ready",
    from: "Northfield Credit Union <statements@northfield-cu.example>",
    category: "designed",
    html: FULL_BLEED_BACKGROUND,
    text: crlf([
      "Northfield Credit Union",
      "",
      "Hello Priya,",
      "",
      "Your statement for October 2026 is now available in online banking. Your closing balance was $8,412.37.",
      "",
      "Payments received: $3,150.00",
      "Fees charged: $0.00",
      "",
      "View statement: https://northfield-cu.example/statements/2026-10",
    ]),
    expected: {
      surface: { light: "paper", dark: "paper" },
      present: [
        "Northfield Credit Union",
        "Your statement for October 2026 is now available",
        "$8,412.37",
        "$3,150.00",
      ],
      folded: [],
      quoted: false,
      absent: ["<script"],
    },
  },
  {
    slug: "designed-dark-brand-newsletter",
    subject: "Cities are quietest at 4:12 a.m.",
    from: "Night Shift <issue@nightshift.example>",
    category: "designed",
    html: DARK_DESIGNED_NEWSLETTER,
    text: crlf([
      "NIGHT SHIFT / VOL. 9",
      "",
      "Cities are quietest at 4:12 a.m.",
      "",
      "We spent a month with the people who work while everyone else sleeps: bakers, bus mechanics, air-traffic assistants. Here is what they notice that the rest of us miss.",
      "",
      "Next issue lands in two weeks. Browse the archive: https://nightshift.example/archive",
      "Unsubscribe: https://nightshift.example/unsub",
    ]),
    expected: {
      surface: { light: "paper", dark: "paper" },
      present: [
        "NIGHT SHIFT / VOL. 9",
        "Cities are quietest at 4:12 a.m.",
        "bakers, bus mechanics, air-traffic assistants",
        "Browse the archive",
      ],
      folded: [],
      quoted: false,
      absent: ["<script"],
    },
  },
  {
    slug: "designed-product-launch-bg-image-vml",
    subject: "Meet Lumen: the desk lamp that follows the sun",
    from: "Lumen <launch@lumen.example>",
    category: "designed",
    html: PRODUCT_LAUNCH_BACKGROUND_IMAGE,
    text: crlf([
      "Meet Lumen",
      "The desk lamp that follows the sun.",
      "",
      "Pre-order for $129.00: https://lumen.example/launch",
      "",
      "Lumen adjusts colour temperature from 2200K to 6500K across the day, so your evenings stay warm and your mornings stay sharp. Ships in November.",
    ]),
    expected: {
      surface: { light: "paper", dark: "paper" },
      present: [
        "Meet Lumen",
        "The desk lamp that follows the sun.",
        "Pre-order for $129.00",
        "Ships in November.",
      ],
      folded: [],
      quoted: false,
      absent: ["<script"],
    },
  },
  {
    slug: "designed-mjml-digest",
    subject: "Your team digest: five merged, two waiting",
    from: "Codeline <digest@codeline.example>",
    category: "designed",
    html: MJML_EMAIL,
    text: crlf([
      "Your team digest",
      "",
      "Five pull requests merged and two reviews are waiting on you this week.",
      "",
      "Open the review queue: https://codeline.example/digest/week-42",
    ]),
    expected: {
      surface: { light: "paper", dark: "paper" },
      present: [
        "Your team digest",
        "Five pull requests merged and two reviews are waiting on you this week.",
        "Open the review queue",
      ],
      folded: [],
      quoted: false,
      absent: ["<script"],
    },
  },
  {
    slug: "designed-two-column-inline-block",
    subject: "Two picks for the weekend",
    from: "Weekender <picks@weekender.example>",
    category: "designed",
    html: TWO_COLUMN_INLINE_BLOCK,
    text: crlf([
      "Two picks for the weekend",
      "",
      "Riverside Saturday Market",
      "Forty stalls, a cider tent and a brass band from ten.",
      "",
      "Open-air Lido swim",
      "Last weekend before the pool closes for winter.",
    ]),
    expected: {
      surface: { light: "paper", dark: "paper" },
      present: [
        "Two picks for the weekend",
        "Riverside Saturday Market",
        "Open-air Lido swim",
        "Forty stalls, a cider tent and a brass band from ten.",
      ],
      folded: [],
      quoted: false,
      absent: ["<script"],
    },
  },
  {
    slug: "designed-wide-800-table",
    subject: "Quarterly wholesale price list",
    from: "Timber Co Sales <sales@timberco.example>",
    category: "designed",
    html: WIDE_800_TABLE,
    text: crlf([
      "Quarterly wholesale price list",
      "",
      "WH-2201  Oak plank, 2.4 m, kiln dried  Q3 $1,180.00  Q4 $1,240.00  +5.1%  In stock",
      "WH-2208  Birch ply, 18 mm, 8x4 sheet  Q3 $74.50  Q4 $71.00  -4.7%  Ships in 5 days",
      "",
      "Prices exclude delivery. Contact sales@timberco.example for volume terms.",
    ]),
    expected: {
      surface: { light: "paper", dark: "paper" },
      present: [
        "Quarterly wholesale price list",
        "Oak plank, 2.4 m, kiln dried",
        "$1,240.00",
        "Prices exclude delivery.",
      ],
      folded: [],
      quoted: false,
      absent: ["<script"],
    },
  },
  {
    slug: "designed-hidden-view-in-browser",
    subject: "Field Notes no. 77",
    from: "Field Notes <editor@fieldnotes.example>",
    category: "designed",
    html: HIDDEN_VIEW_IN_BROWSER,
    text: crlf([
      "Field Notes no. 77",
      "",
      "The heron is back on the lower marsh after a three-week absence, standing motionless where the reed bed meets the channel.",
      "",
      "Water levels are down eleven centimetres on last month, and the first redwings have arrived from the north.",
      "",
      "Unsubscribe: https://fieldnotes.example/unsubscribe",
    ]),
    expected: {
      surface: { light: "paper", dark: "paper" },
      present: [
        "Field Notes no. 77",
        "The heron is back on the lower marsh",
        "the first redwings have arrived from the north",
      ],
      folded: [],
      quoted: false,
      absent: ["<script"],
    },
  },
];
