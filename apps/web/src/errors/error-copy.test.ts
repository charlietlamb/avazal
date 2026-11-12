import { describe, expect, test } from "bun:test";
import {
  connectToast,
  permissionToast,
  signInToast,
} from "@/errors/connect-copy";
import { errorToast, inlineErrorCopy } from "@/errors/error-copy";

describe("errorToast", () => {
  test("keeps the trace id out of the copy and in the details", () => {
    expect(
      errorToast({ _tag: "ServerError", message: null, traceId: "trace-1" })
    ).toEqual({
      id: "ServerError:Something went wrong on our side",
      title: "Something went wrong on our side",
      description: "Try again in a moment.",
      details: "ServerError · trace-1",
      action: "retry",
    });
  });

  test("never shows the raw code for a reconnect", () => {
    expect(
      errorToast({ _tag: "ReconnectRequired", message: null, traceId: "t-9" })
    ).toEqual({
      id: "ReconnectRequired:Gmail needs reconnecting",
      title: "Gmail needs reconnecting",
      description: "Avazal lost access to your Gmail.",
      details: "ReconnectRequired · t-9",
      action: "reconnect",
    });
  });

  test("has no details without a trace id", () => {
    expect(
      errorToast({ _tag: "Network", message: "Failed to fetch", traceId: null })
        .details
    ).toBeNull();
  });

  test("uses the server message for an unknown tag", () => {
    expect(
      errorToast({
        _tag: "Unknown",
        message: "Gmail said no",
        traceId: null,
        serverTag: "SendRejected",
      })
    ).toEqual({
      id: "Unknown:Something went wrong",
      title: "Something went wrong",
      description: "Gmail said no",
      details: "SendRejected",
      action: "retry",
    });
  });

  test("keeps a thrown script error out of the copy", () => {
    expect(
      errorToast({
        _tag: "Unknown",
        message: "x is not a function",
        traceId: null,
        serverTag: null,
      })
    ).toMatchObject({ description: null, details: "x is not a function" });
  });

  test("titles a chat rejection with the server's reason", () => {
    expect(
      errorToast({
        _tag: "ChatRejected",
        message: "Join this channel to do that",
        traceId: "trace-2",
      })
    ).toEqual({
      id: "ChatRejected:Join this channel to do that",
      title: "Join this channel to do that",
      description: null,
      details: "ChatRejected · trace-2",
      action: null,
    });
  });

  test("gives identical errors the same id", () => {
    const network = { _tag: "Network", message: null, traceId: null } as const;
    expect(errorToast(network).id).toBe(
      errorToast({ ...network, message: "Load failed" }).id
    );
  });
});

describe("inlineErrorCopy", () => {
  test("matches the toast title and falls back to retry", () => {
    expect([
      inlineErrorCopy({ _tag: "Network", message: null, traceId: null }),
      inlineErrorCopy({ _tag: "NotFound", message: null, traceId: null }),
    ]).toEqual([
      { title: "Can't reach Avazal", action: "retry" },
      { title: "This isn't here anymore", action: "retry" },
    ]);
  });
});

describe("connectToast", () => {
  test("explains a known code", () => {
    expect(connectToast("access_denied")).toEqual({
      id: "connect:access_denied",
      title: "Gmail access wasn't granted",
      description: "Allow access when Google asks to connect your inbox.",
      details: null,
      action: "connect",
    });
  });

  test("falls back for an unknown code", () => {
    expect(connectToast("state_mismatch")).toEqual({
      id: "connect:state_mismatch",
      title: "Gmail couldn't be connected",
      description: "Try connecting again.",
      details: null,
      action: "connect",
    });
  });
});

describe("signInToast", () => {
  test("tells a cancelled Google sign-in apart from a stale one", () => {
    expect([
      signInToast("access_denied"),
      signInToast("state_mismatch"),
      signInToast("something_else"),
    ]).toEqual([
      {
        id: "sign-in:access_denied",
        title: "Google sign-in was cancelled",
        description: "Sign in again when you're ready.",
        details: null,
        action: "retry",
      },
      {
        id: "sign-in:state_mismatch",
        title: "Google sign-in didn't finish",
        description:
          "It took too long or started in another tab. Sign in again.",
        details: null,
        action: "retry",
      },
      {
        id: "sign-in:something_else",
        title: "Couldn't sign you in with Google",
        description: "Try again in a moment.",
        details: null,
        action: "retry",
      },
    ]);
  });
});

describe("permissionToast", () => {
  test("a denied calendar grant names Calendar and leaves mail alone", () => {
    expect(permissionToast("access_denied", "calendar")).toEqual({
      id: "permissions:calendar:access_denied",
      title: "Calendar access wasn't granted",
      description: "Mail keeps working. Connect Calendar when you're ready.",
      details: null,
      action: null,
    });
  });

  test("a denied postmaster grant offers to ask again", () => {
    expect(permissionToast("access_denied", "postmaster")).toMatchObject({
      title: "Postmaster access wasn't granted",
      action: "updatePermissions",
    });
  });
});
