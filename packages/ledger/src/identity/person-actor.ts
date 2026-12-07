export const NOT_A_PERSON = /^(avazal:|[^:]+:(bot|app):)/;

export const isPersonActor = (actor: string) => !NOT_A_PERSON.test(actor);
