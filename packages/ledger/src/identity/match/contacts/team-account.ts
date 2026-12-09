import type { Contact } from "../store/sealed-contact";

export type FoundContact = Contact & { readonly team?: boolean };

export const slackTeammate = (
  team: string,
  user: { readonly homeTeam?: string; readonly guest: boolean }
) => user.homeTeam === team && !user.guest;

export const githubTeammate = (
  login: string,
  install: { readonly account: string; readonly accountType: string },
  members: ReadonlySet<string>
) =>
  install.accountType === "Organization"
    ? members.has(login.toLowerCase())
    : login.toLowerCase() === install.account.toLowerCase();
