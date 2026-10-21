export interface FakeOtherContactInput {
  readonly email: string;
  readonly name?: string;
}

interface OtherContact extends FakeOtherContactInput {
  readonly deleted: boolean;
  readonly resourceName: string;
  readonly version: number;
}

export interface PeopleState {
  readonly contacts: Map<string, OtherContact>;
  epoch: number;
  nextId: number;
  version: number;
}

export const makePeopleState = (): PeopleState => ({
  contacts: new Map(),
  epoch: 0,
  nextId: 0,
  version: 0,
});

const OTHER_CONTACTS_PATH = "/v1/otherContacts";
const EXPIRED =
  "Sync token is expired. Clear local cache and retry call without the sync token.";

const peopleError = (code: number, status: string, message: string) =>
  Response.json({ error: { code, message, status } }, { status: code });

const expiredToken = () =>
  Response.json(
    {
      error: {
        code: 400,
        message: EXPIRED,
        status: "FAILED_PRECONDITION",
        details: [
          {
            "@type": "type.googleapis.com/google.rpc.ErrorInfo",
            reason: "EXPIRED_SYNC_TOKEN",
            domain: "people.googleapis.com",
          },
        ],
      },
    },
    { status: 400 }
  );

const save = (
  state: PeopleState,
  contact: Omit<OtherContact, "version">
): OtherContact => {
  state.version += 1;
  const saved = { ...contact, version: state.version };
  state.contacts.set(saved.resourceName, saved);
  return saved;
};

export const addOtherContact = (
  state: PeopleState,
  input: FakeOtherContactInput
) => {
  state.nextId += 1;
  return save(state, {
    ...input,
    resourceName: `otherContacts/c${state.nextId}`,
    deleted: false,
  }).resourceName;
};

export const removeOtherContact = (
  state: PeopleState,
  resourceName: string
) => {
  const contact = state.contacts.get(resourceName);
  if (contact !== undefined) {
    save(state, { ...contact, deleted: true });
  }
};

const resource = (contact: OtherContact, fields: ReadonlySet<string>) => {
  const etag = `%${contact.resourceName.split("/")[1]}-${contact.version}`;
  if (contact.deleted) {
    return {
      resourceName: contact.resourceName,
      etag,
      metadata: { deleted: true },
    };
  }
  return {
    resourceName: contact.resourceName,
    etag,
    ...(fields.has("names") && contact.name !== undefined
      ? { names: [{ displayName: contact.name }] }
      : {}),
    ...(fields.has("emailAddresses")
      ? { emailAddresses: [{ value: contact.email }] }
      : {}),
  };
};

const tokenVersion = (state: PeopleState, token: string) => {
  const [epoch, version] = token.split("-").map(Number);
  return epoch === state.epoch && Number.isInteger(version)
    ? version
    : undefined;
};

export const isPeoplePath = (path: string) => path === OTHER_CONTACTS_PATH;

export const handlePeople = (
  state: PeopleState,
  request: Request,
  url: URL
) => {
  const params = url.searchParams;
  const readMask = params.get("readMask");
  if (request.method !== "GET") {
    return peopleError(404, "NOT_FOUND", "Requested entity was not found.");
  }
  if (readMask === null) {
    return peopleError(
      400,
      "INVALID_ARGUMENT",
      "Request must set field mask in 'readMask'."
    );
  }
  const token = params.get("syncToken");
  const since = token === null ? 0 : tokenVersion(state, token);
  if (since === undefined) {
    return expiredToken();
  }
  const fields = new Set(readMask.split(","));
  const contacts = [...state.contacts.values()].filter(
    (contact) => contact.version > since && (token !== null || !contact.deleted)
  );
  const start = Number(params.get("pageToken") ?? "0");
  const end = start + Math.min(Number(params.get("pageSize") ?? "100"), 1000);
  const last = end >= contacts.length;
  return Response.json({
    otherContacts: contacts
      .slice(start, end)
      .map((contact) => resource(contact, fields)),
    ...(last ? {} : { nextPageToken: String(end) }),
    ...(last && params.get("requestSyncToken") === "true"
      ? { nextSyncToken: `${state.epoch}-${state.version}` }
      : {}),
    totalSize: contacts.length,
  });
};
