import { hashedId } from "../store/event-version";

export const workIdOf = (orgId: string, subject: string) =>
  hashedId("wrk", orgId, subject);
