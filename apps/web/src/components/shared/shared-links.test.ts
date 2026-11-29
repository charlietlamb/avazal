import { describe, expect, it } from "bun:test";
import { referralOf } from "@/components/auth/request-access/request-stage";
import { requestAccessHref } from "@/components/shared/shared-links";

describe("requestAccessHref", () => {
  it("sends the visitor to request access with the shared object as the source", () => {
    expect(requestAccessHref("lst_F0LIST")).toBe("/?from=lst_F0LIST");
    expect(referralOf(requestAccessHref("tsk_F0LIST.Rec1").slice(1))).toEqual({
      referrerUserId: undefined,
      sourceObjectId: "tsk_F0LIST.Rec1",
    });
  });

  it("encodes an id so it can't add its own parameters", () => {
    expect(
      referralOf(requestAccessHref("lst_x&via=usr_evil").slice(1))
    ).toEqual({
      referrerUserId: undefined,
      sourceObjectId: "lst_x&via=usr_evil",
    });
  });
});
