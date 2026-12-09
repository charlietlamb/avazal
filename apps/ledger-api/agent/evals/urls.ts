import { slackRedirectUrl } from "@avazal/search/text/slack";

const TEAM = "T0AUTUMN1";

export const SITE = "https://app.avazal.com";

export const slack = (channel: string, ts: string) =>
  slackRedirectUrl(TEAM, channel, ts);

export const linear = (issue: string, slug: string) =>
  `https://linear.app/autumn/issue/${issue}/${slug}`;

export const pull = (number: number) =>
  `https://github.com/autumn-pricing/autumn/pull/${number}`;

export const gmail = (thread: string) =>
  `https://mail.google.com/mail/u/0/#all/${thread}`;
