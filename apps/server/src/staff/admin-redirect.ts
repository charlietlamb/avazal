import type { Fetch } from "../http/server-busy";

const ADMIN_HOST = "admin.avazal.com";
const STAFF_PAGE = "https://www.avazal.com/staff";

export const withAdminRedirect =
  (fallback: Fetch): Fetch =>
  (request) =>
    new URL(request.url).hostname === ADMIN_HOST
      ? Promise.resolve(Response.redirect(STAFF_PAGE, 308))
      : fallback(request);
