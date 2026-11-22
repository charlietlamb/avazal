import {
  COMPANIES,
  type ContactKey,
  charlie,
  external,
  PULLS,
  type PullKey,
  pullUrl,
  REQUESTS,
  type RequestKey,
  type StoryRequest,
  team,
} from "@avazal/fixtures/story";

export const METRICS = {
  arr: "$4.8M",
  arrGrowth: "56% year over year",
  nrr: "138%",
  grossMargin: "78%",
  burn: "$380k a month",
  cash: "$11.9M",
  runway: "31 months",
  customers: 64,
  enterprise: 9,
  creditPrice: "$0.01",
} as const;

const staff = { charlie, ...team };

export type StaffKey = keyof typeof staff;

export const staffName = (key: StaffKey) => staff[key].name;

export const contactName = (key: ContactKey) => external[key].name;

export const who = (key: ContactKey) => {
  const person = external[key];
  return `${person.name} (${person.title}, ${COMPANIES[person.employer].name})`;
};

export const prLink = (pull: PullKey) =>
  `[#${PULLS[pull].number} ${PULLS[pull].title}](${pullUrl(PULLS[pull].number)})`;

export const dueText = (days: number) =>
  days < 0 ? `shipped ${-days} days ago` : `due in ${days} days`;

export const requestsFor = (customer: StoryRequest["customer"]) =>
  (Object.entries(REQUESTS) as [RequestKey, StoryRequest][]).filter(
    ([, request]) => request.customer === customer
  );

export const requestTable = (
  entries: readonly (readonly [RequestKey, StoryRequest])[]
) =>
  [
    "| Request | Requested by | Owner | Status | Due |",
    "| --- | --- | --- | --- | --- |",
    ...entries.map(
      ([, request]) =>
        `| ${request.title} | ${contactName(request.requester)} | ${staffName(request.owner)} | ${request.status} | ${dueText(request.dueInDays)} |`
    ),
  ].join("\n");

export const bullets = (items: readonly string[]) =>
  items.map((item) => `- ${item}`).join("\n");

export const numbered = (items: readonly string[]) =>
  items.map((item, index) => `${index + 1}. ${item}`).join("\n");
