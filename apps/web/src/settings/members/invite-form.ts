import { Schema } from "effect";
import {
  INVITE_ROLES,
  type InviteRole,
  ROLE_LABELS,
} from "@/settings/members/member-access";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export const inviteEmailValidator = Schema.standardSchemaV1(
  Schema.Trim.pipe(
    Schema.nonEmptyString({ message: () => "Enter an email address" }),
    Schema.pattern(EMAIL, {
      message: () => "That doesn't look like an email address",
    })
  )
);

export const INVITE_ROLE_OPTIONS = INVITE_ROLES.map((role) => ({
  value: role,
  label: ROLE_LABELS[role],
}));

export const isInviteRole = (value: string): value is InviteRole =>
  INVITE_ROLES.some((role) => role === value);
