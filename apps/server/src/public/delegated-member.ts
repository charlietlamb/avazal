import type { Member } from "@avazal/schema/principal";
import { Context } from "effect";

/* Set only by the public API after it has verified an API key, so the dashboard handlers it calls in-process act for that member. */
export class DelegatedMember extends Context.Tag(
  "@avazal/server/DelegatedMember"
)<DelegatedMember, Member>() {}
