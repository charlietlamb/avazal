export const NOT_A_PERSON = /^(avazal:|[^:]+:(bot|app):)/;

const OPAQUE_ID = /^(avazal|linear|slack):/;

export const UNKNOWN_NAME = "Unknown";

export const isPersonActor = (actor: string) => !NOT_A_PERSON.test(actor);

export const accountName = (actor: string) =>
  (!OPAQUE_ID.test(actor) && actor.split(":").at(-1)) || UNKNOWN_NAME;
