import {
  defaultAlias,
  type SendAsAlias,
  type SendAsAliases,
} from "@avazal/schema/mail/sending/send-as";

export const aliasLabel = (alias: SendAsAlias) => {
  const name = alias.displayName.trim();
  return name === "" ? alias.email : `${name} <${alias.email}>`;
};

export const chosenAlias = (
  aliases: SendAsAliases,
  from: string | null | undefined
) => aliases.find((alias) => alias.email === from) ?? defaultAlias(aliases);

export const showsFromPicker = (
  aliases: readonly SendAsAlias[] | undefined
): aliases is SendAsAliases => (aliases?.length ?? 0) > 1;
