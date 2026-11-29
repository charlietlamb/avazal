import type { Database } from "@avazal/db/client";
import {
  accessRequest,
  account,
  chatMember,
  chatWorkspace,
  member,
  memberDeparture,
  organization,
  session,
  user,
} from "@avazal/db/schema";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import { and, asc, desc, eq, isNull, or } from "drizzle-orm";
import { Option } from "effect";
import { SLACK_SIGNIN_PROVIDER_ID } from "../connections/chat-providers";
import { slackSigninOf } from "../connections/slack-signin-claims";

export type Db = typeof Database.Service;
export type Reader = Pick<Db, "select">;

export interface MemberRow {
  readonly id: string;
  readonly organizationId: string;
  readonly role: string;
}

const memberColumns = {
  id: member.id,
  organizationId: member.organizationId,
  role: member.role,
};

const firstMember = async (
  db: Reader,
  userId: string
): Promise<MemberRow | undefined> => {
  const [row] = await db
    .select(memberColumns)
    .from(member)
    .where(eq(member.userId, userId))
    .orderBy(asc(member.createdAt))
    .limit(1);
  return row;
};

const lastActiveMember = async (
  db: Reader,
  userId: string
): Promise<MemberRow | undefined> => {
  const [row] = await db
    .select(memberColumns)
    .from(session)
    .innerJoin(
      member,
      and(
        eq(member.organizationId, session.activeOrganizationId),
        eq(member.userId, userId)
      )
    )
    .where(eq(session.userId, userId))
    .orderBy(desc(session.updatedAt))
    .limit(1);
  return row;
};

export const autoJoinOrganizationId = async (
  db: Reader,
  userId: string,
  domain: string | null
) => {
  if (!domain) {
    return;
  }
  const [row] = await db
    .select({ id: organization.id })
    .from(organization)
    .leftJoin(
      memberDeparture,
      and(
        eq(memberDeparture.organizationId, organization.id),
        eq(memberDeparture.userId, userId)
      )
    )
    .where(
      and(
        eq(organization.autoJoinDomain, domain),
        isNull(memberDeparture.userId)
      )
    );
  return row?.id;
};

export const findUser = async (db: Reader, userId: string) => {
  const [row] = await db
    .select({
      email: user.email,
      emailVerified: user.emailVerified,
      name: user.name,
    })
    .from(user)
    .where(eq(user.id, userId));
  return row;
};

export const accessApproved = async (db: Reader, userId: string) => {
  const [row] = await db
    .select({ id: accessRequest.id })
    .from(accessRequest)
    .where(
      and(
        eq(accessRequest.userId, userId),
        eq(accessRequest.status, "approved")
      )
    )
    .limit(1);
  return row !== undefined;
};

export const slackSignins = async (db: Reader, userId: string) => {
  const signins = await db
    .select({ idToken: account.idToken })
    .from(account)
    .where(
      and(
        eq(account.userId, userId),
        eq(account.providerId, SLACK_SIGNIN_PROVIDER_ID)
      )
    );
  return signins.flatMap(({ idToken }) =>
    Option.toArray(slackSigninOf(idToken))
  );
};

export const teamOrganizationId = async (db: Reader, userId: string) => {
  const people = await slackSignins(db, userId);
  if (people.length === 0) {
    return;
  }
  const [row] = await db
    .select({ id: chatWorkspace.organizationId })
    .from(chatWorkspace)
    .innerJoin(
      chatMember,
      and(
        eq(chatMember.workspaceId, chatWorkspace.id),
        eq(chatMember.isGuest, false),
        eq(chatMember.isDeleted, false)
      )
    )
    .leftJoin(
      memberDeparture,
      and(
        eq(memberDeparture.organizationId, chatWorkspace.organizationId),
        eq(memberDeparture.userId, userId)
      )
    )
    .where(
      and(
        eq(chatWorkspace.provider, SLACK_PROVIDER_ID),
        isNull(memberDeparture.userId),
        or(
          ...people.map((person) =>
            and(
              eq(chatWorkspace.externalId, person.teamId),
              eq(chatMember.externalId, person.userId)
            )
          )
        )
      )
    )
    .orderBy(asc(chatWorkspace.createdAt))
    .limit(1);
  return row?.id;
};

export const signsInOnlyWith = async (
  db: Reader,
  userId: string,
  providerId: string
) => {
  const rows = await db
    .select({ providerId: account.providerId })
    .from(account)
    .where(eq(account.userId, userId));
  return rows.length > 0 && rows.every((row) => row.providerId === providerId);
};

export const findMember = async (
  db: Reader,
  userId: string,
  organizationId: string
): Promise<MemberRow | undefined> => {
  const [row] = await db
    .select(memberColumns)
    .from(member)
    .where(
      and(eq(member.userId, userId), eq(member.organizationId, organizationId))
    )
    .limit(1);
  return row;
};

export const existingMember = async (db: Reader, userId: string) =>
  (await lastActiveMember(db, userId)) ?? (await firstMember(db, userId));

export const sessionOrganizationId = async (
  db: Reader,
  token: string,
  userId: string
) => {
  const [row] = await db
    .select({ organizationId: session.activeOrganizationId })
    .from(session)
    .where(and(eq(session.token, token), eq(session.userId, userId)));
  return row?.organizationId;
};
