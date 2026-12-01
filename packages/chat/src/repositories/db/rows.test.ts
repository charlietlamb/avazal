import { expect, test } from "bun:test";
import { Member } from "@avazal/schema/chat/chat";
import { MessageFields } from "@avazal/schema/chat/messages/message";
import { Arbitrary, FastCheck as fc, Schema } from "effect";
import { memberFromRow, messageFieldsFromRow } from "./rows";

const members = Arbitrary.make(Member).map(
  ({ appId: _appId, ...member }): Member => member
);

const memberRow = (member: Member) => ({
  ...member,
  isDeleted: member.deleted,
  isGuest: member.guest,
  isAdmin: member.admin,
});

const messageRow = (fields: MessageFields) => ({
  externalId: fields.id,
  sentAt: fields.sentAt,
  authorExternalId:
    fields.author._tag === "Member" ? fields.author.memberId : null,
  appProfile: null,
  kind: fields.kind,
  system: fields.system,
  content: fields.content,
  attachments: fields.attachments,
  threadRootId: fields.thread?.rootId ?? null,
  replyCount: fields.thread?.replyCount ?? 0,
  replyMemberIds: fields.thread?.replyMemberIds ?? [],
  latestReplyAt: fields.thread?.latestReplyAt ?? null,
  isBroadcast: fields.thread?.broadcast ?? false,
  isLocked: fields.thread?.locked ?? false,
  editedAt: fields.editedAt,
  restricted: fields.restricted,
});

const plainAuthor = Arbitrary.make(MessageFields)
  .filter((fields) => !JSON.stringify(fields).includes('"__proto__"'))
  .map((fields) => ({
    ...fields,
    author:
      fields.author._tag === "Member"
        ? { _tag: "Member" as const, memberId: fields.author.memberId }
        : { _tag: "Unknown" as const },
  }));

test("memberFromRow returns the validated member with its opened cells", () => {
  fc.assert(
    fc.property(members, (member) => {
      const row = memberRow(member) as Parameters<typeof memberFromRow>[0];
      expect(memberFromRow(row)).toEqual(Schema.validateSync(Member)(member));
    }),
    { numRuns: 50, seed: 1 }
  );
});

test("messageFieldsFromRow returns the validated fields with its opened cells", () => {
  fc.assert(
    fc.property(plainAuthor, (fields) => {
      const row = messageRow(fields) as unknown as Parameters<
        typeof messageFieldsFromRow
      >[0];
      expect(messageFieldsFromRow(row)).toEqual(
        Schema.validateSync(MessageFields)(fields)
      );
    }),
    { numRuns: 50, seed: 1 }
  );
});

test("unsealed columns are still validated", () => {
  const [member] = fc.sample(members, { numRuns: 1, seed: 3 });
  if (member === undefined) {
    throw new Error("no sample");
  }
  const row = { ...memberRow(member), kind: "robot" } as unknown as Parameters<
    typeof memberFromRow
  >[0];
  expect(() => memberFromRow(row)).toThrow();
});
