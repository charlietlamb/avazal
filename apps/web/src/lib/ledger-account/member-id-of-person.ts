import { personOf } from "@avazal/ledger/schema/person-of";
import { AuthRequestError } from "@/lib/auth/auth-result";

interface Membership {
  readonly id: string;
  readonly userId: string;
}

export const memberIdOfPerson = (
  members: readonly Membership[],
  personId: string
): string => {
  const member = members.find(
    (candidate) => personOf(candidate.userId) === personId
  );
  if (member === undefined) {
    throw new AuthRequestError("That person is not a member", 404);
  }
  return member.id;
};
