import type { AgentDeviceId } from "@avazal/schema/agents/device-id";
import {
  ClaimedRun,
  type DeviceReport,
  DeviceRunStatus,
  type DeviceRunUpdate,
  DeviceView,
} from "@avazal/schema/agents/devices";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { Schema } from "effect";
import { absorbCookies, apiHeaders } from "../auth/api-session";
import type { CookieJar } from "../auth/cookie-jar";

const Session = Schema.Struct({
  user: Schema.Struct({ id: Schema.String }),
  session: Schema.Struct({ activeOrganizationId: Schema.String }),
});
export class DeviceSessionEnded extends Error {}
export const makeDeviceClient = (apiUrl: string, jar: CookieJar) => {
  const call = async (
    path: string,
    signal: AbortSignal,
    method = "GET",
    body?: unknown
  ) => {
    const response = await fetch(new URL(path, apiUrl), {
      method,
      signal,
      headers: { ...apiHeaders(jar), "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    absorbCookies(jar, response);
    if (response.status === 401 || response.status === 403) {
      throw new DeviceSessionEnded("Sign in to run agents on this computer.");
    }
    if (!response.ok) {
      throw new Error(`Device request answered ${response.status}`);
    }
    return response.json() as Promise<unknown>;
  };
  const path = (id: AgentDeviceId) =>
    `/v1/agents/devices/${encodeURIComponent(id)}`;
  return {
    session: (signal: AbortSignal) =>
      call("/api/auth/get-session", signal)
        .then((body) =>
          Schema.decodeUnknownPromise(Session)(body).catch(() => {
            throw new DeviceSessionEnded("Sign in to a workspace first.");
          })
        )
        .then(
          ({ user, session }) => `${session.activeOrganizationId}:${user.id}`
        ),
    report: (id: AgentDeviceId, report: DeviceReport, signal: AbortSignal) =>
      call(path(id), signal, "PUT", report).then(
        Schema.decodeUnknownPromise(DeviceView)
      ),
    claim: (id: AgentDeviceId, signal: AbortSignal) =>
      call(`${path(id)}/claim`, signal, "POST").then(
        Schema.decodeUnknownPromise(Schema.NullOr(ClaimedRun))
      ),
    events: (id: AgentRunId, update: DeviceRunUpdate, signal: AbortSignal) =>
      call(
        `/v1/agents/device-runs/${encodeURIComponent(id)}/events`,
        signal,
        "POST",
        update
      ).then(Schema.decodeUnknownPromise(DeviceRunStatus)),
  };
};
export type DeviceClient = ReturnType<typeof makeDeviceClient>;
