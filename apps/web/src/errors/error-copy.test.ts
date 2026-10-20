import { describe, expect, test } from "bun:test";
import { connectToast, signInToast } from "@/errors/connect-copy";
import { errorToast, inlineErrorCopy } from "@/errors/error-copy";

describe("errorToast", () => {
  test("shows the trace id on a server error", () => {
    expect(
      errorToast(
        { _tag: "ServerError", message: null, traceId: "trace-1" },
        false
      )
    ).toEqual({
      id: "ServerError:Something went wrong on our side",
      title: "Something went wrong on our side",
      description: "Try again in a moment. Reference trace-1.",
      action: "retry",
    });
  });

  test("names the trace id once in dev", () => {
    expect(
      errorToast(
        { _tag: "ServerError", message: null, traceId: "trace-1" },
        true
      ).description
    ).toBe("Try again in a moment.\nServerError · trace-1");
  });

  test("adds the tag and trace id in dev", () => {
    expect(
      errorToast({ _tag: "Unauthorized", message: null, traceId: "t-9" }, true)
    ).toEqual({
      id: "Unauthorized:You're signed out",
      title: "You're signed out",
      description:
        "Sign in again to pick up where you left off.\nUnauthorized · t-9",
      action: "signIn",
    });
  });

  test("uses the server message for an unknown tag", () => {
    expect(
      errorToast(
        {
          _tag: "Unknown",
          message: "Gmail said no",
          traceId: null,
          serverTag: "SendRejected",
        },
        false
      )
    ).toEqual({
      id: "Unknown:Something went wrong",
      title: "Something went wrong",
      description: "Gmail said no",
      action: "retry",
    });
  });

  test("gives identical errors the same id", () => {
    const network = { _tag: "Network", message: null, traceId: null } as const;
    expect(errorToast(network, false).id).toBe(
      errorToast({ ...network, message: "Load failed" }, false).id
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
      action: "connect",
    });
  });

  test("falls back for an unknown code", () => {
    expect(connectToast("state_mismatch")).toEqual({
      id: "connect:state_mismatch",
      title: "Gmail couldn't be connected",
      description: "Try connecting again.",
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
        action: "retry",
      },
      {
        id: "sign-in:state_mismatch",
        title: "Google sign-in didn't finish",
        description:
          "It took too long or started in another tab. Sign in again.",
        action: "retry",
      },
      {
        id: "sign-in:something_else",
        title: "Couldn't sign you in with Google",
        description: "Try again in a moment.",
        action: "retry",
      },
    ]);
  });
});
