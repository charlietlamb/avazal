import { plain } from "@avazal/fixtures/chat-board-builders";
import {
  COMPANIES,
  COMPANY,
  PULLS,
  type PullKey,
  pullUrl,
  REPOSITORY,
} from "@avazal/fixtures/story";
import type { Attachment } from "@avazal/schema/chat/messages/message";

export const pullCard = (
  key: PullKey,
  author: string,
  summary: string,
  reviewers: string
): Attachment => ({
  _tag: "Card",
  title: `#${PULLS[key].number} ${PULLS[key].title}`,
  titleUrl: pullUrl(PULLS[key].number),
  pretext: null,
  text: plain(summary),
  authorName: author,
  authorIconUrl: null,
  fields: [
    { title: "Repository", value: REPOSITORY.full, short: true },
    { title: "Reviewers", value: reviewers, short: true },
  ],
  imageUrl: null,
  footer: "GitHub",
  color: "#2EB67D",
});

export const alertCard = (
  title: string,
  detail: string,
  service: string,
  severity: "warn" | "alert" | "recovered"
): Attachment => ({
  _tag: "Card",
  title,
  titleUrl: "https://app.datadoghq.com/monitors",
  pretext: null,
  text: plain(detail),
  authorName: "Datadog",
  authorIconUrl: COMPANIES.datadog.logo,
  fields: [
    { title: "Service", value: service, short: true },
    { title: "Status", value: severity.toUpperCase(), short: true },
  ],
  imageUrl: null,
  footer: "Datadog monitor",
  color: { warn: "#ECB22E", alert: "#E01E5A", recovered: "#2EB67D" }[severity],
});

export const docLink = (
  path: string,
  title: string,
  text: string
): Attachment => ({
  _tag: "Unfurl",
  url: `${COMPANY.docs}/${path}`,
  title,
  text,
  imageUrl: null,
  imageSize: null,
  service: `${COMPANY.name} Docs`,
  serviceIconUrl: COMPANY.logo,
});
