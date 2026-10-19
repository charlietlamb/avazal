const data = (text: string) => Buffer.from(text).toString("base64url");

const header = (name: string, value: string) => ({ name, value });

const text = (mimeType: string, body: string) => ({
  mimeType,
  headers: [header("Content-Type", `${mimeType}; charset="UTF-8"`)],
  body: { data: data(body), size: body.length },
});

export const ORIGINAL_MESSAGE_ID = "<mmid_8h2kq9@fund.example>";

export const gmailMailerDaemon = {
  id: "18f0a1b2c3d4e5f6",
  threadId: "18f0a1a0a0a0a0a0",
  labelIds: ["INBOX", "UNREAD"],
  snippet:
    "Address not found Your message wasn't delivered to gone@northwind.example",
  internalDate: "1792310400000",
  payload: {
    mimeType: "multipart/report",
    headers: [
      header("From", "Mail Delivery Subsystem <mailer-daemon@googlemail.com>"),
      header("To", "charlie@fund.example"),
      header("Subject", "Delivery Status Notification (Failure)"),
      header("Auto-Submitted", "auto-replied"),
      header("In-Reply-To", ORIGINAL_MESSAGE_ID),
      header("References", ORIGINAL_MESSAGE_ID),
      header(
        "Content-Type",
        'multipart/report; boundary="000000000000a1b2c3"; report-type=delivery-status'
      ),
    ],
    parts: [
      {
        mimeType: "multipart/related",
        parts: [
          {
            mimeType: "multipart/alternative",
            parts: [
              text(
                "text/plain",
                "\r\n** Address not found **\r\n\r\nYour message wasn't delivered to gone@northwind.example because the address couldn't be found, or is unable to receive mail.\r\n"
              ),
              text(
                "text/html",
                "<p><b>Address not found</b></p><p>Your message wasn't delivered to <a>gone@northwind.example</a> because the address couldn't be found, or is unable to receive mail.</p>"
              ),
            ],
          },
          {
            mimeType: "image/png",
            filename: "icon.png",
            headers: [
              header("Content-ID", "<icon.png>"),
              header("Content-Disposition", "attachment; filename=icon.png"),
            ],
            body: { attachmentId: "ANGjdJ8icon", size: 1450 },
          },
        ],
      },
      {
        mimeType: "message/delivery-status",
        headers: [header("Content-Type", "message/delivery-status")],
        body: { size: 0 },
        parts: [
          {
            mimeType: "",
            headers: [
              header("Reporting-MTA", "dns; googlemail.com"),
              header("Received-From-MTA", "dns; charlie@fund.example"),
              header("Arrival-Date", "Sun, 18 Oct 2026 03:00:00 -0700 (PDT)"),
              header("X-Original-Message-ID", ORIGINAL_MESSAGE_ID),
            ],
          },
          {
            mimeType: "",
            headers: [
              header("Final-Recipient", "rfc822; gone@northwind.example"),
              header("Action", "failed"),
              header("Status", "5.1.1"),
              header(
                "Remote-MTA",
                "dns; aspmx.l.google.com. (2607:f8b0:4864:20::1b, the server for the domain northwind.example.)"
              ),
              header(
                "Diagnostic-Code",
                "smtp; 550-5.1.1 The email account that you tried to reach does not exist. Please try double-checking the recipient's email address for typos or unnecessary spaces. For more information, go to https://support.google.com/mail/?p=NoSuchUser 41be03b00d2f7-b6a1c2 - gsmtp"
              ),
              header(
                "Last-Attempt-Date",
                "Sun, 18 Oct 2026 03:00:01 -0700 (PDT)"
              ),
            ],
          },
        ],
      },
      {
        mimeType: "message/rfc822",
        headers: [header("Content-Type", "message/rfc822")],
        body: { size: 0 },
        parts: [
          {
            mimeType: "text/plain",
            headers: [
              header("From", "Charlie Lamb <charlie@fund.example>"),
              header("To", "gone@northwind.example"),
              header("Subject", "Quick intro"),
              header("Message-ID", ORIGINAL_MESSAGE_ID),
              header("Content-Type", 'text/plain; charset="UTF-8"'),
            ],
            body: { data: data("Hi there"), size: 8 },
          },
        ],
      },
    ],
  },
};

const OUTLOOK_STATUS = [
  "Reporting-MTA: dns;AM0PR02MB1234.eurprd02.prod.outlook.com",
  "Received-From-MTA: dns;mail-ed1-f44.google.com",
  "Arrival-Date: Sun, 18 Oct 2026 10:00:02 +0000",
  "",
  "Final-Recipient: rfc822;maya@contoso.example",
  "Action: failed",
  "Status: 5.7.515",
  "Diagnostic-Code: smtp;550 5.7.515 Access denied, sending domain fund.example",
  " doesn't meet the required authentication level. The sender's domain in the",
  " 5322.From address doesn't meet the authentication requirements defined for",
  " the sender.",
  "",
].join("\r\n");

const OUTLOOK_HEADERS = [
  "From: Charlie Lamb <charlie@fund.example>",
  "To: maya@contoso.example",
  "Subject: Following up",
  "Message-ID:",
  ` ${ORIGINAL_MESSAGE_ID}`,
  "Date: Sun, 18 Oct 2026 10:00:00 +0000",
  "",
].join("\r\n");

export const outlookNdr = {
  id: "18f0b2c3d4e5f6a7",
  threadId: "18f0b2c3d4e5f6a7",
  labelIds: ["INBOX", "UNREAD"],
  snippet: "Your message to maya@contoso.example couldn't be delivered.",
  internalDate: "1792317602000",
  payload: {
    mimeType: "multipart/report",
    headers: [
      header("From", "Microsoft Outlook <postmaster@outlook.com>"),
      header("To", "charlie@fund.example"),
      header("Subject", "Undeliverable: Following up"),
      header("Auto-Submitted", "auto-replied"),
      header(
        "Content-Type",
        'multipart/report; report-type=delivery-status; boundary="_000_ndr"'
      ),
    ],
    parts: [
      {
        mimeType: "multipart/alternative",
        parts: [
          text(
            "text/plain",
            "Your message to maya@contoso.example couldn't be delivered.\r\n\r\nfund.example suspected spam.\r\n"
          ),
          text(
            "text/html",
            "<p>Your message to maya@contoso.example couldn't be delivered.</p>"
          ),
        ],
      },
      text("message/delivery-status", OUTLOOK_STATUS),
      text("text/rfc822-headers", OUTLOOK_HEADERS),
    ],
  },
};
