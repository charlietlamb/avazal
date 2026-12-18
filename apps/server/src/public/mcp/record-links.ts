import type { Rpc } from "@avazal/agent-api/rpc";
import { SITE_ORIGIN } from "@avazal/schema/public/endpoints";
import { rpcPath } from "@avazal/schema/public/rpc";
import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import { VIEWABLE_PATH } from "@avazal/schema/refs/viewable";
import { ShareToken } from "@avazal/schema/refs/viewable-share";
import { Schema } from "effect";

const OBJECT_LINK = /^\/o\/[^/?#]+(?:\?message=[^&#]*)?$/;
const RUN_QUERY = /^\?run=[^&#]+$/;
const QUERY_OR_FRAGMENT = /[?#]/;
const PATH_SEGMENT = /^[^/?#]+$/;
const SHARE_PREFIX = "/share/";
const isShareToken = Schema.is(ShareToken);

const isRecordLink = (path: string) =>
  OBJECT_LINK.test(path) ||
  (VIEWABLE_PATH.test(path) && !QUERY_OR_FRAGMENT.test(path)) ||
  (path.startsWith(WORKSPACE_PATHS.agents) &&
    RUN_QUERY.test(path.slice(WORKSPACE_PATHS.agents.length))) ||
  (path.startsWith(`${WORKSPACE_PATHS.triggers}/`) &&
    PATH_SEGMENT.test(path.slice(WORKSPACE_PATHS.triggers.length + 1)));

const recordLink = (
  site: string,
  shareResponse: boolean,
  key: string,
  value: unknown
) => {
  if (
    key !== "url" ||
    typeof value !== "string" ||
    !value.startsWith(SITE_ORIGIN)
  ) {
    return value;
  }
  const path = value.slice(SITE_ORIGIN.length);
  const isShareLink =
    shareResponse &&
    path.startsWith(SHARE_PREFIX) &&
    isShareToken(path.slice(SHARE_PREFIX.length));
  return isShareLink || isRecordLink(path) ? `${site}${path}` : value;
};

export const withRecordLinks = (rpc: Rpc, site: string): Rpc =>
  site === SITE_ORIGIN
    ? rpc
    : async (path, body) => {
        const response = await rpc(path, body);
        if (
          !(
            response.ok &&
            response.headers.get("content-type")?.startsWith("application/json")
          )
        ) {
          return response;
        }
        const text = await response.text();
        const shareResponse =
          path === rpcPath("shares", "get") ||
          path === rpcPath("shares", "update");
        const parsed: unknown = JSON.parse(text, (key, value: unknown) =>
          recordLink(site, shareResponse, key, value)
        );
        const headers = new Headers(response.headers);
        headers.delete("content-length");
        return new Response(JSON.stringify(parsed), {
          status: response.status,
          statusText: response.statusText,
          headers,
        });
      };
