import type { Member } from "@avazal/schema/principal";
import { Context } from "effect";

export class DelegatedMember extends Context.Tag(
  "@avazal/server/DelegatedMember"
)<DelegatedMember, Member>() {}
