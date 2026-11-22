import {
  type BoardConversation,
  conversation,
  id,
} from "@avazal/fixtures/chat-board-builders";
import { LAUNCH_TRACKER_FILE } from "@avazal/fixtures/chat-board-surfaces";
import {
  BILLING_APP,
  CHANNELS,
  COMPANY,
  MEMBERS,
  REQUEST_LIST,
} from "@avazal/fixtures/story";
import type { ConversationFields } from "@avazal/schema/chat/chat";
import { billing } from "./channels/billing";
import { customers } from "./channels/customers";
import { design } from "./channels/design";
import { dmAna } from "./channels/dm-ana";
import { dmDaniel } from "./channels/dm-daniel";
import { dmMaya } from "./channels/dm-maya";
import { dmPriya } from "./channels/dm-priya";
import { dmSarah } from "./channels/dm-sarah";
import { dmTom } from "./channels/dm-tom";
import { eng } from "./channels/eng";
import { extFigma } from "./channels/ext-figma";
import { extNvidia } from "./channels/ext-nvidia";
import { extShopify } from "./channels/ext-shopify";
import { extStripe } from "./channels/ext-stripe";
import { extVercel } from "./channels/ext-vercel";
import { general } from "./channels/general";
import { designTrio, selfNotes } from "./channels/group-self";
import { hiring } from "./channels/hiring";
import { incidents } from "./channels/incidents";
import { leadership } from "./channels/leadership";
import { product } from "./channels/product";
import { random } from "./channels/random";
import { sales } from "./channels/sales";
import { type Entry, messagesOf } from "./script";

type Fields = Pick<ConversationFields, "externalId" | "kind"> &
  Partial<ConversationFields>;

interface Spec {
  readonly entries: readonly Entry[];
  readonly everyone?: true;
  readonly fields: Fields;
  readonly unread: number;
}

const TEAM = ["charlie", "maya", "daniel", "priya", "sarah", "tom"] as const;

const channel = (
  externalId: string,
  name: string,
  purpose: string,
  rest: Partial<ConversationFields> = {}
): Fields => ({
  externalId: id(externalId),
  kind: "channel",
  name,
  purpose,
  ...rest,
});

const shared = (externalId: string, name: string, partner: string): Fields =>
  channel(externalId, name, `${COMPANY.name} and ${partner}`, {
    shared: "external",
  });

const dm = (externalId: string, member: keyof typeof MEMBERS): Fields => ({
  externalId: id(externalId),
  kind: "dm",
  dmMemberId: id(MEMBERS[member]),
});

const SPECS: readonly Spec[] = [
  {
    fields: channel(CHANNELS.general, "general", "Company-wide announcements"),
    entries: general,
    everyone: true,
    unread: 2,
  },
  {
    fields: channel(
      CHANNELS.eng,
      "eng",
      "Engineering, deploys and pull requests",
      { topic: "Freeze Thursday 16:00 for Black Friday week" }
    ),
    entries: eng,
    everyone: true,
    unread: 3,
  },
  {
    fields: channel(
      CHANNELS.design,
      "design",
      "Product design, reviews and the invoice and credit work",
      {
        topic: "Reviews, crits and anything with pixels in it",
        tabs: [
          {
            kind: "list",
            label: "Q4 launch tracker",
            fileId: LAUNCH_TRACKER_FILE.id,
          },
        ],
      }
    ),
    entries: design,
    everyone: true,
    unread: 0,
  },
  {
    fields: channel(
      CHANNELS.product,
      "product",
      "Roadmap, PRDs and pricing decisions"
    ),
    entries: product,
    everyone: true,
    unread: 1,
  },
  {
    fields: channel(
      CHANNELS.billing,
      "billing-approvals",
      `Refunds, plan changes and limit overrides from ${BILLING_APP}`
    ),
    entries: billing,
    everyone: true,
    unread: 1,
  },
  {
    fields: channel(
      CHANNELS.customers,
      "customers",
      "Customer escalations, wins and the request list",
      {
        tabs: [
          {
            kind: "list",
            label: REQUEST_LIST.title,
            fileId: id(REQUEST_LIST.fileId),
          },
        ],
      }
    ),
    entries: customers,
    everyone: true,
    unread: 4,
  },
  {
    fields: channel(CHANNELS.sales, "sales", "Pipeline, deals and forecasts"),
    entries: sales,
    everyone: true,
    unread: 0,
  },
  {
    fields: {
      ...channel(CHANNELS.leadership, "leadership", "Founders and leads"),
      kind: "private",
    },
    entries: leadership,
    unread: 2,
  },
  {
    fields: channel(
      CHANNELS.incidents,
      "incidents",
      "Datadog alerts, pages and postmortems"
    ),
    entries: incidents,
    everyone: true,
    unread: 5,
  },
  {
    fields: channel(
      CHANNELS.hiring,
      "hiring",
      "Open roles and candidate debriefs"
    ),
    entries: hiring,
    everyone: true,
    unread: 0,
  },
  {
    fields: channel(CHANNELS.random, "random", "Everything that isn't work"),
    entries: random,
    everyone: true,
    unread: 1,
  },
  {
    fields: shared(CHANNELS.nvidia, "ext-nvidia", "NVIDIA"),
    entries: extNvidia,
    unread: 6,
  },
  {
    fields: shared(CHANNELS.shopify, "ext-shopify", "Shopify"),
    entries: extShopify,
    unread: 3,
  },
  {
    fields: shared(CHANNELS.figma, "ext-figma", "Figma"),
    entries: extFigma,
    unread: 0,
  },
  {
    fields: shared(CHANNELS.stripe, "ext-stripe", "Stripe"),
    entries: extStripe,
    unread: 1,
  },
  {
    fields: shared(CHANNELS.vercel, "ext-vercel", "Vercel"),
    entries: extVercel,
    unread: 0,
  },
  { fields: dm(CHANNELS.dmMaya, "maya"), entries: dmMaya, unread: 2 },
  { fields: dm(CHANNELS.dmDaniel, "daniel"), entries: dmDaniel, unread: 1 },
  { fields: dm(CHANNELS.dmPriya, "priya"), entries: dmPriya, unread: 0 },
  { fields: dm(CHANNELS.dmSarah, "sarah"), entries: dmSarah, unread: 1 },
  { fields: dm(CHANNELS.dmTom, "tom"), entries: dmTom, unread: 1 },
  { fields: dm(CHANNELS.dmAna, "ana"), entries: dmAna, unread: 1 },
  {
    fields: {
      externalId: id("G0MAYADANIELPRIYA"),
      kind: "group",
      name: "Maya, Daniel, Priya",
    },
    entries: designTrio,
    unread: 0,
  },
  {
    fields: {
      externalId: id(`D0${MEMBERS.charlie.slice(2)}`),
      kind: "self",
      dmMemberId: id(MEMBERS.charlie),
    },
    entries: selfNotes,
    unread: 0,
  },
];

const participantsOf = (entries: readonly Entry[]) => [
  ...new Set(
    entries.flatMap(([, , author, , extra]) => [
      author,
      ...(extra?.replies?.map(([, replyAuthor]) => replyAuthor) ?? []),
    ])
  ),
];

const memberIdsOf = (spec: Spec) => {
  const keys = new Set<string>([
    "charlie",
    ...(spec.everyone ? TEAM : []),
    ...(spec.fields.kind === "dm" || spec.fields.kind === "self"
      ? []
      : participantsOf(spec.entries)),
  ]);
  const dmMember = spec.fields.dmMemberId;
  return [
    ...[...keys]
      .filter((key): key is keyof typeof MEMBERS => key in MEMBERS)
      .map((key) => id(MEMBERS[key])),
    ...(dmMember === null || dmMember === undefined ? [] : [dmMember]),
  ].filter((value, index, all) => all.indexOf(value) === index);
};

export const conversationsOf = (now: Date): readonly BoardConversation[] =>
  SPECS.map((spec) => {
    const messages = messagesOf(now, spec.entries);
    const ordered = [...messages].sort(
      (left, right) => left.sentAt.getTime() - right.sentAt.getTime()
    );
    return conversation(spec.fields, {
      memberIds: memberIdsOf(spec),
      lastReadId: ordered.at(ordered.length - 1 - spec.unread)?.id ?? null,
      messages,
    });
  });
