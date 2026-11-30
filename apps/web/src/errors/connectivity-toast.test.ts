import { describe, expect, test } from "bun:test";
import type { FailureToast } from "@avazal/ui/components/toast/show-failure-toast";
import {
  CONNECTIVITY_TOAST_ID,
  makeConnectivityToast,
} from "@/errors/connectivity-toast";
import { errorToast } from "@/errors/error-copy";
import type { ConnectivityStatus } from "@/lib/network/connectivity";

const harness = () => {
  let status: ConnectivityStatus = "online";
  const listeners = new Set<() => void>();
  const shown: FailureToast[] = [];
  const dismissed: string[] = [];
  const rechecks = { count: 0 };
  const toast = makeConnectivityToast(
    {
      recheck: () => {
        rechecks.count += 1;
        return Promise.resolve();
      },
      status: () => status,
      subscribe: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    {
      dismiss: (id) => dismissed.push(id),
      show: (failure) => shown.push(failure),
    }
  );
  const become = (next: ConnectivityStatus) => {
    status = next;
    for (const listener of listeners) {
      listener();
    }
  };
  return { become, dismissed, rechecks, shown, toast };
};

const unreachable = errorToast({
  _tag: "ServerUnreachable",
  message: null,
  traceId: null,
});

describe("makeConnectivityToast", () => {
  test("a failure that recovers on its own shows nothing", () => {
    const { become, dismissed, shown } = harness();
    become("failing");
    become("online");
    expect(shown).toEqual([]);
    expect(dismissed).toEqual([]);
  });

  test("a lasting outage shows one toast that goes away on recovery", async () => {
    const { become, dismissed, rechecks, shown } = harness();
    become("failing");
    become("unreachable");
    expect(shown.map(({ id, title }) => [id, title])).toEqual([
      [CONNECTIVITY_TOAST_ID, "Can't reach Avazal"],
    ]);
    shown[0]?.action?.run();
    await Promise.resolve();
    expect(rechecks.count).toBe(1);
    expect(shown).toHaveLength(2);
    become("online");
    expect(dismissed).toEqual([CONNECTIVITY_TOAST_ID]);
  });

  test("an offline device says so, without a retry", () => {
    const { become, shown } = harness();
    become("offline");
    expect(shown.map(({ title, action }) => [title, action])).toEqual([
      ["You're offline", undefined],
    ]);
  });

  test("a failed action offers its retry and stays until acted on", () => {
    const { become, dismissed, shown, toast } = harness();
    let retried = 0;
    toast.actionFailed(unreachable, () => {
      retried += 1;
    });
    shown[0]?.action?.run();
    become("online");
    expect(retried).toBe(1);
    expect(shown.map(({ id }) => id)).toEqual([CONNECTIVITY_TOAST_ID]);
    expect(dismissed).toEqual([]);
  });

  test("a failed action during an outage adds no second toast", () => {
    const { become, shown, toast } = harness();
    become("unreachable");
    toast.actionFailed(unreachable, () => undefined);
    expect(shown).toHaveLength(1);
  });
});
