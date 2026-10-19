import type { FakeMessageInput, FakePart, StoredMessage } from "./mailbox";

export interface FakeBounce {
  readonly diagnostic: string;
  readonly status: string;
}

const MAILER_DAEMON = "Mail Delivery Subsystem <mailer-daemon@googlemail.com>";
const ADDRESS_LIST_SEPARATOR = /,(?=(?:[^"]*"[^"]*")*[^"]*$)/;
const ANGLE_ADDRESS = /<([^>]+)>\s*$/;

const header = (name: string, value: string) => ({ name, value });

const textPart = (mimeType: string, text: string): FakePart => ({
  mimeType,
  headers: [header("Content-Type", `${mimeType}; charset="UTF-8"`)],
  body: {
    data: Buffer.from(text).toString("base64url"),
    size: Buffer.byteLength(text),
  },
});

export const recipientsOf = (message: StoredMessage) =>
  [message.to, message.cc ?? "", message.bcc ?? ""]
    .flatMap((list) => list.split(ADDRESS_LIST_SEPARATOR))
    .map((entry) =>
      (entry.match(ANGLE_ADDRESS)?.[1] ?? entry).trim().toLowerCase()
    )
    .filter(Boolean);

const humanText = (recipient: string, bounce: FakeBounce) =>
  bounce.status.startsWith("5.1")
    ? `** Address not found **\r\n\r\nYour message wasn't delivered to ${recipient} because the address couldn't be found, or is unable to receive mail.`
    : `** Message blocked **\r\n\r\nYour message to ${recipient} has been blocked.\r\n\r\nThe response was:\r\n\r\n${bounce.diagnostic}`;

export const bounceReport = (
  sent: StoredMessage,
  recipient: string,
  bounce: FakeBounce,
  owner: string
): FakeMessageInput => ({
  from: MAILER_DAEMON,
  to: owner,
  subject: "Delivery Status Notification (Failure)",
  text: humanText(recipient, bounce),
  threadId: sent.threadId,
  labelIds: ["INBOX", "UNREAD"],
  headers: {
    "Auto-Submitted": "auto-replied",
    "In-Reply-To": sent.messageId,
    References: sent.messageId,
  },
  payload: {
    mimeType: "multipart/report",
    headers: [
      header(
        "Content-Type",
        'multipart/report; boundary="fake_report"; report-type=delivery-status'
      ),
    ],
    parts: [
      textPart("text/plain", humanText(recipient, bounce)),
      {
        mimeType: "message/delivery-status",
        headers: [header("Content-Type", "message/delivery-status")],
        body: { size: 0 },
        parts: [
          {
            mimeType: "",
            headers: [
              header("Reporting-MTA", "dns; googlemail.com"),
              header("X-Original-Message-ID", sent.messageId),
            ],
          },
          {
            mimeType: "",
            headers: [
              header("Final-Recipient", `rfc822; ${recipient}`),
              header("Action", "failed"),
              header("Status", bounce.status),
              header("Diagnostic-Code", `smtp; ${bounce.diagnostic}`),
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
              header("From", sent.from),
              header("To", sent.to),
              header("Subject", sent.subject),
              header("Message-ID", sent.messageId),
            ],
            body: {
              data: Buffer.from(sent.text).toString("base64url"),
              size: Buffer.byteLength(sent.text),
            },
          },
        ],
      },
    ],
  },
});
