import { expect } from "bun:test";
import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import { chatMember } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { and, eq, sql } from "drizzle-orm";
import { Effect, Option } from "effect";
import { ChatAccounts } from "../src/repositories/chat-accounts";
import { ChatDrafts } from "../src/repositories/chat-drafts";
import { ChatLookups } from "../src/repositories/chat-lookups";
import { ChatPreferencesStore } from "../src/repositories/chat-preferences";
import { ChatReads } from "../src/repositories/chat-reads";
import { ChatMembers } from "../src/repositories/sealed-tables";
import {
  ChatTestLive,
  conversation,
  joined,
  MAYA,
  message,
  setUpWorkspace,
  upsert,
  x,
} from "./chat-fixtures";

const CANARY = "zebracanary";
const CHANNEL = x("C0CANARY");
const canary = (column: string) => `${CANARY}${column}`;

const leaksIn = (table: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* Effect.promise(() =>
      db.execute<{ row: string }>(
        sql.raw(`SELECT t::text AS row FROM ${table} t`)
      )
    );
    const hex = Buffer.from(CANARY).toString("hex");
    return rows.rows
      .filter((row) => row.row.includes(CANARY) || row.row.includes(hex))
      .map(() => table);
  });

const chatTables = Effect.gen(function* () {
  const db = yield* Database;
  const result = yield* Effect.promise(() =>
    db.execute<{ table_name: string }>(
      sql`SELECT table_name FROM information_schema.tables WHERE table_name LIKE 'chat\\_%' ORDER BY table_name`
    )
  );
  return result.rows.map((row) => row.table_name);
});

const seedCanaries = Effect.gen(function* () {
  const seeded = yield* setUpWorkspace("atrest", canary("workspacename"));
  yield* (yield* ChatAccounts).upsertWorkspace({
    organizationId: seeded.owner.organizationId,
    provider: "sandbox",
    externalId: x("T0atrest"),
    name: canary("workspacename"),
    domain: canary("workspacedomain"),
    iconUrl: `https://${canary("workspaceicon")}.test/i.png`,
    ownAppId: null,
    plan: null,
    status: "live",
  });
  yield* seeded.apply([
    {
      _tag: "OrgUpserted",
      org: {
        externalId: x("E0ORG"),
        name: canary("orgname"),
        domain: canary("orgdomain"),
        iconUrl: canary("orgicon"),
        isHome: true,
      },
    },
    {
      _tag: "MemberUpserted",
      member: {
        externalId: MAYA,
        orgExternalId: null,
        kind: "person",
        name: `Maya ${canary("membername")}`,
        displayName: canary("memberdisplay"),
        title: canary("membertitle"),
        email: `maya.${CANARY}@acme.test`,
        avatarUrl: canary("memberavatar"),
        timeZone: "Europe/London",
        pronouns: canary("memberpronouns"),
        fields: [{ label: "Team", value: canary("memberfield") }],
        status: {
          emoji: "palm_tree",
          text: canary("memberstatus"),
          expiresAt: null,
        },
        deleted: false,
        guest: false,
        admin: false,
      },
    },
    {
      _tag: "UsergroupsSet",
      usergroups: [
        {
          externalId: x("S0GROUP"),
          handle: canary("grouphandle"),
          name: canary("groupname"),
          description: canary("groupdescription"),
          memberIds: [MAYA],
        },
      ],
    },
    conversation(CHANNEL, {
      name: canary("channelname"),
      topic: canary("channeltopic"),
      purpose: canary("channelpurpose"),
      tabs: [{ kind: "pins", label: canary("channeltab"), fileId: null }],
    }),
    joined(CHANNEL),
    {
      _tag: "FileUpserted",
      file: {
        id: x("F0FILE"),
        name: `${canary("filename")}.pdf`,
        title: canary("filetitle"),
        mimeType: "application/pdf",
        fileType: "pdf",
        mode: "hosted",
        size: 10,
        imageSize: null,
        access: "ok",
        deletedAt: null,
      },
      source: {
        url: `https://files.test/${canary("fileurl")}`,
        thumbUrl: `https://files.test/${canary("filethumb")}`,
      },
    },
    upsert(
      message("100", `ship the ${canary("messagecontent")} today`, {
        fileIds: [x("F0FILE")],
        attachments: [
          {
            _tag: "Unfurl",
            url: `https://${canary("unfurlurl")}.test`,
            title: canary("unfurltitle"),
            text: null,
            imageUrl: null,
            imageSize: null,
            service: null,
            serviceIconUrl: null,
          },
        ],
      }),
      CHANNEL
    ),
    upsert(
      message("101", "deploy finished", {
        author: {
          _tag: "App",
          appId: x("A0APP"),
          name: canary("appname"),
          iconUrl: null,
          iconEmoji: null,
          memberId: null,
        },
      }),
      CHANNEL
    ),
    upsert(
      message("102", "", {
        kind: "system",
        system: {
          _tag: "renamed",
          oldName: canary("oldname"),
          name: canary("newname"),
        },
      }),
      CHANNEL
    ),
  ]);
  const ids = yield* (yield* ChatLookups).conversationIds(seeded.accountId, [
    CHANNEL,
  ]);
  const conversationId = Option.getOrThrow(
    Option.fromNullable(ids.get(CHANNEL))
  );
  yield* (yield* ChatDrafts).save(seeded.owner, {
    conversationId,
    threadRootId: null,
    content: {
      blocks: [
        {
          _tag: "Section",
          inlines: [{ _tag: "Text", text: canary("draftcontent") }],
        },
      ],
    },
  });
  yield* (yield* ChatPreferencesStore).set(seeded.owner, {
    keywords: [canary("keyword")],
  });
  return { ...seeded, conversationId };
});

it.layer(ChatTestLive)("chat at rest", (it) => {
  it.effect(
    "no chat table holds a canary in plaintext and every value reads back",
    () =>
      Effect.gen(function* () {
        const { owner, workspaceId, conversationId } = yield* seedCanaries;
        const tables = yield* chatTables;
        const leaks = yield* Effect.forEach(tables, leaksIn);
        expect(leaks.flat()).toEqual([]);

        const reads = yield* ChatReads;
        const sidebar = Option.getOrThrow(
          yield* reads.sidebar(owner, workspaceId)
        );
        const page = Option.getOrThrow(
          yield* reads.messages(owner, conversationId, {})
        );
        const drafts = Option.getOrThrow(
          yield* (yield* ChatDrafts).list(owner, workspaceId)
        );
        const preferences = yield* (yield* ChatPreferencesStore).get(owner);
        expect({
          workspace: [sidebar.workspace.name, sidebar.workspace.domain],
          orgs: sidebar.orgs.map((org) => [org.name, org.domain, org.iconUrl]),
          channel: sidebar.rows.map((row) => [
            row.conversation.name,
            row.conversation.topic,
            row.conversation.purpose,
            row.conversation.tabs.map((tab) => tab.label),
          ]),
          messages: page.messages.map((entry) => ({
            id: entry.id,
            author: entry.author,
            content: entry.content,
            system: entry.system,
            attachments: entry.attachments.map((attachment) =>
              attachment._tag === "Unfurl" ? attachment.title : null
            ),
            files: entry.files.map((file) => [file.name, file.title]),
          })),
          member: page.members.map((member) => [
            member.name,
            member.displayName,
            member.title,
            member.email,
            member.avatarUrl,
            member.pronouns,
            member.fields,
            member.status?.text,
          ]),
          drafts: drafts.drafts.map((draft) => draft.content),
          keywords: preferences.keywords,
        }).toEqual({
          workspace: [canary("workspacename"), canary("workspacedomain")],
          orgs: [[canary("orgname"), canary("orgdomain"), canary("orgicon")]],
          channel: [
            [
              canary("channelname"),
              canary("channeltopic"),
              canary("channelpurpose"),
              [canary("channeltab")],
            ],
          ],
          messages: [
            {
              id: x("100"),
              author: { _tag: "Member", memberId: MAYA },
              content: {
                blocks: [
                  {
                    _tag: "Section",
                    inlines: [
                      {
                        _tag: "Text",
                        text: `ship the ${canary("messagecontent")} today`,
                      },
                    ],
                  },
                ],
              },
              system: null,
              attachments: [canary("unfurltitle")],
              files: [[`${canary("filename")}.pdf`, canary("filetitle")]],
            },
            {
              id: x("101"),
              author: {
                _tag: "App",
                appId: x("A0APP"),
                name: canary("appname"),
                iconUrl: null,
                iconEmoji: null,
                memberId: null,
              },
              content: {
                blocks: [
                  {
                    _tag: "Section",
                    inlines: [{ _tag: "Text", text: "deploy finished" }],
                  },
                ],
              },
              system: null,
              attachments: [],
              files: [],
            },
            {
              id: x("102"),
              author: { _tag: "Member", memberId: MAYA },
              content: {
                blocks: [
                  { _tag: "Section", inlines: [{ _tag: "Text", text: "" }] },
                ],
              },
              system: {
                _tag: "renamed",
                oldName: canary("oldname"),
                name: canary("newname"),
              },
              attachments: [],
              files: [],
            },
          ],
          member: [
            [
              `Maya ${canary("membername")}`,
              canary("memberdisplay"),
              canary("membertitle"),
              `maya.${CANARY}@acme.test`,
              canary("memberavatar"),
              canary("memberpronouns"),
              [{ label: "Team", value: canary("memberfield") }],
              canary("memberstatus"),
            ],
          ],
          drafts: [
            {
              blocks: [
                {
                  _tag: "Section",
                  inlines: [{ _tag: "Text", text: canary("draftcontent") }],
                },
              ],
            },
          ],
          keywords: [canary("keyword")],
        });
      })
  );

  it.effect("a member is found by email through the lookup column", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const { workspaceId, apply } = yield* setUpWorkspace("lookup");
      const person = (externalId: string, email: string | null) => ({
        _tag: "MemberUpserted" as const,
        member: {
          externalId: x(externalId),
          orgExternalId: null,
          kind: "person" as const,
          name: externalId,
          displayName: null,
          title: null,
          email,
          avatarUrl: null,
          timeZone: null,
          pronouns: null,
          fields: [],
          status: null,
          deleted: false,
          guest: false,
          admin: false,
        },
      });
      yield* apply([
        person("U0MAYA", "maya@acme.test"),
        person("U0BOB", "bob@acme.test"),
        person("U0BOT", null),
      ]);
      const sealed = yield* SealedTables;
      const found = (email: string) =>
        sealed.lookup(ChatMembers, "emailLookup", workspaceId, email).pipe(
          Effect.flatMap((lookup) =>
            Effect.promise(() =>
              db
                .select({ id: chatMember.externalId })
                .from(chatMember)
                .where(and(eq(chatMember.workspaceId, workspaceId), lookup))
            )
          ),
          Effect.map((rows) => rows.map((row) => row.id))
        );
      expect([
        yield* found(" MAYA@Acme.test "),
        yield* found("bob@acme.test"),
        yield* found("nobody@acme.test"),
      ]).toEqual([["U0MAYA"], ["U0BOB"], []]);
    })
  );
});
