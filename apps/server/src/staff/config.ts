export const APP_ORIGIN = "https://www.avazal.com";
export const STAFF_ORIGIN = "https://admin.avazal.com";
export const STAFF_HOST = new URL(STAFF_ORIGIN).host;
export const APP_SIGN_IN = `${APP_ORIGIN}/api/staff/sign-in`;
export const SESSION_HANDOFF = "/staff/session";

export interface StaffConfig {
  readonly cursorKey: Uint8Array;
}
