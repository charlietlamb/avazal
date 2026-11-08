import type {
  BlockId,
  SendBlock,
  SendVerdict,
  SendWarning,
} from "@avazal/schema/mail/sending/deliverability";
import { URL_SHORTENER_HOSTS } from "@avazal/schema/mail/sending/deliverability";
import { domainOf, isManagedByGoogle } from "./health/domain-checks";
import { hasHiddenText, hostOf, linksIn, linkTextMismatches } from "./links";

const WORKSPACE_DAILY_MESSAGES = 2000;
const PERSONAL_DAILY_MESSAGES = 500;
const WORKSPACE_DAILY_EXTERNAL_RECIPIENTS = 3000;
const API_RECIPIENTS_PER_MESSAGE = 100;
const PERSONAL_MANY_RECIPIENTS = 20;
const FAKE_THREAD_PREFIX = /^\s*(re|fwd?|fw)\s*:/i;

const BLOCKED_EXTENSIONS = new Set([
  "ade",
  "adp",
  "apk",
  "appx",
  "appxbundle",
  "bat",
  "cab",
  "chm",
  "cmd",
  "com",
  "cpl",
  "diagcab",
  "diagcfg",
  "diagpack",
  "dll",
  "dmg",
  "ex",
  "ex_",
  "exe",
  "hta",
  "img",
  "ins",
  "iso",
  "isp",
  "jar",
  "jnlp",
  "js",
  "jse",
  "lib",
  "lnk",
  "mde",
  "mdt",
  "mdw",
  "msc",
  "msi",
  "msix",
  "msixbundle",
  "msp",
  "mst",
  "nsh",
  "pif",
  "ps1",
  "scr",
  "sct",
  "shb",
  "sys",
  "vb",
  "vbe",
  "vbs",
  "vhd",
  "vxd",
  "wsc",
  "wsf",
  "wsh",
  "xll",
]);

const OVERRIDABLE: Record<BlockId, boolean> = {
  recipient_suppressed: false,
  recipient_domain_unreachable: true,
  sender_auth_failing: false,
  send_limit_reached: false,
  blocked_attachment: false,
  unsafe_link: true,
};

export interface VerdictDraft {
  readonly attachmentNames: readonly string[];
  readonly html: string | undefined;
  readonly isReply: boolean;
  readonly recipients: readonly string[];
  readonly senderEmail: string;
  readonly subject: string;
  readonly takenSlots: readonly string[];
  readonly text: string;
}

export interface VerdictContext {
  readonly externalRecipientsLastDay: ReadonlySet<string>;
  readonly messagesLastDay: number;
  readonly rejectingDomains: ReadonlySet<string>;
  readonly senderAuthFailing: boolean;
  readonly suppressed: ReadonlySet<string>;
  readonly unreachableDomains: ReadonlySet<string>;
  readonly unsafeLinks: readonly string[];
}

const block = (id: BlockId, message: string): SendBlock => ({
  id,
  message,
  overridable: OVERRIDABLE[id],
});

const list = (values: readonly string[]) => [...new Set(values)].join(", ");

const extensionOf = (name: string) =>
  name.includes(".") ? (name.split(".").at(-1) ?? "").toLowerCase() : "";

export const draftLinks = (draft: VerdictDraft) =>
  linksIn(draft.text, draft.html);

const recipientBlocks = (draft: VerdictDraft, context: VerdictContext) => {
  const suppressed = draft.recipients.filter((address) =>
    context.suppressed.has(address)
  );
  const unreachable = [...new Set(draft.recipients.map(domainOf))].filter(
    (domain) => context.unreachableDomains.has(domain)
  );
  return [
    ...(suppressed.length > 0
      ? [
          block(
            "recipient_suppressed",
            `${list(suppressed)} bounced before because the address doesn't exist. Remove ${suppressed.length === 1 ? "it" : "them"} to send.`
          ),
        ]
      : []),
    ...(unreachable.length > 0
      ? [
          block(
            "recipient_domain_unreachable",
            `${list(unreachable)} can't receive mail. Check the address for typos.`
          ),
        ]
      : []),
  ];
};

const limitBlocks = (draft: VerdictDraft, context: VerdictContext) => {
  const senderDomain = domainOf(draft.senderEmail);
  const external = new Set(context.externalRecipientsLastDay);
  for (const address of draft.recipients) {
    if (domainOf(address) !== senderDomain) {
      external.add(address);
    }
  }
  if (draft.recipients.length > API_RECIPIENTS_PER_MESSAGE) {
    return [
      block(
        "send_limit_reached",
        `Gmail allows ${API_RECIPIENTS_PER_MESSAGE} recipients per message sent from an app. This one has ${draft.recipients.length}. Split it into smaller sends.`
      ),
    ];
  }
  const personal = isManagedByGoogle(senderDomain);
  const dailyMessages = personal
    ? PERSONAL_DAILY_MESSAGES
    : WORKSPACE_DAILY_MESSAGES;
  if (context.messagesLastDay >= dailyMessages) {
    return [
      block(
        "send_limit_reached",
        `You've sent ${context.messagesLastDay} messages in 24 hours, ${personal ? "Gmail" : "Google Workspace"}'s daily limit.`
      ),
    ];
  }
  if (external.size > WORKSPACE_DAILY_EXTERNAL_RECIPIENTS) {
    return [
      block(
        "send_limit_reached",
        `This would take you past ${WORKSPACE_DAILY_EXTERNAL_RECIPIENTS} external recipients in 24 hours, Google Workspace's daily limit.`
      ),
    ];
  }
  return [];
};

const contentBlocks = (draft: VerdictDraft, context: VerdictContext) => {
  const blocked = draft.attachmentNames.filter((name) =>
    BLOCKED_EXTENSIONS.has(extensionOf(name))
  );
  return [
    ...(context.senderAuthFailing
      ? [
          block(
            "sender_auth_failing",
            `Mail from ${domainOf(draft.senderEmail)} fails DMARC, and its policy tells receivers to reject or junk it. Fix SPF or DKIM in Sending health first.`
          ),
        ]
      : []),
    ...(blocked.length > 0
      ? [
          block(
            "blocked_attachment",
            `Gmail blocks ${list(blocked)}. Share ${blocked.length === 1 ? "it" : "them"} as a Drive link instead.`
          ),
        ]
      : []),
    ...(context.unsafeLinks.length > 0
      ? [
          block(
            "unsafe_link",
            `Google Web Risk flags ${list(context.unsafeLinks.map(hostOf))} as unsafe.`
          ),
        ]
      : []),
  ];
};

const warnings = (
  draft: VerdictDraft,
  context: VerdictContext
): readonly SendWarning[] => {
  const rejecting = [...new Set(draft.recipients.map(domainOf))].filter(
    (domain) => context.rejectingDomains.has(domain)
  );
  const shorteners = draftLinks(draft)
    .map(hostOf)
    .filter((host) => URL_SHORTENER_HOSTS.has(host));
  const mismatched = linkTextMismatches(draft.html);
  const found: SendWarning[] = [];
  if (rejecting.length > 0) {
    found.push({
      id: "recent_policy_rejections",
      message: `${list(rejecting)} rejected your mail recently. It may reject this too.`,
    });
  }
  if (shorteners.length > 0) {
    found.push({
      id: "url_shortener",
      message: `Spam filters distrust ${list(shorteners)} links. Use the full link.`,
    });
  }
  if (mismatched.length > 0) {
    found.push({
      id: "mismatched_link",
      message: `A link says ${list(mismatched)} but goes somewhere else.`,
    });
  }
  if (hasHiddenText(draft.html)) {
    found.push({
      id: "hidden_text",
      message:
        "The message has hidden text, which spam filters treat as a trick.",
    });
  }
  if (!draft.isReply && FAKE_THREAD_PREFIX.test(draft.subject)) {
    found.push({
      id: "fake_reply",
      message:
        "The subject starts like a reply, but this is a new conversation.",
    });
  }
  if (draft.takenSlots.length > 0) {
    found.push({
      id: "slot_taken",
      message: `${list(draft.takenSlots)} got booked after this draft was written. Regenerate for new times.`,
    });
  }
  if (
    isManagedByGoogle(domainOf(draft.senderEmail)) &&
    draft.recipients.length > PERSONAL_MANY_RECIPIENTS
  ) {
    found.push({
      id: "many_recipients",
      message: `Sending to ${draft.recipients.length} people from a personal Gmail address looks like bulk mail.`,
    });
  }
  return found;
};

export const verdict = (
  draft: VerdictDraft,
  context: VerdictContext
): SendVerdict => ({
  blocks: [
    ...recipientBlocks(draft, context),
    ...limitBlocks(draft, context),
    ...contentBlocks(draft, context),
  ],
  warnings: warnings(draft, context),
});
