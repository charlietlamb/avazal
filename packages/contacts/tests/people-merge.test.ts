import { describe, expect, test } from "bun:test";
import {
  enrichContact,
  type PeopleProfile,
  personChange,
} from "../src/domain/people-merge";

const derived = { name: "ada", company: "Acme" };

const profile: PeopleProfile = {
  emails: ["ada@acme.example"],
  name: "Ada Lovelace",
  photoUrl: "https://photos.example/ada.png",
  company: "Analytical Engines",
  title: "Engineer",
};

describe("enrichContact", () => {
  test("People beats the domain-derived name and company", () => {
    expect(enrichContact(derived, [profile])).toEqual({
      name: "Ada Lovelace",
      company: "Analytical Engines",
      photoUrl: "https://photos.example/ada.png",
      title: "Engineer",
    });
  });

  test("without a profile the derived values stay and People fields clear", () => {
    expect(enrichContact(derived, [])).toEqual({
      name: "ada",
      company: "Acme",
      photoUrl: null,
      title: null,
    });
  });

  test("missing People fields fall back per field", () => {
    expect(
      enrichContact(derived, [{ ...profile, name: null, company: null }])
    ).toMatchObject({ name: "ada", company: "Acme", title: "Engineer" });
  });

  test("a later profile only fills fields the first lacks", () => {
    expect(
      enrichContact(derived, [
        { ...profile, title: null },
        { ...profile, name: "Other", title: "Countess" },
      ])
    ).toMatchObject({ name: "Ada Lovelace", title: "Countess" });
  });
});

describe("personChange", () => {
  test("normalizes and dedupes addresses, skipping default photos", () => {
    expect(
      personChange({
        resourceName: "people/c1",
        names: [{ displayName: " Ada " }],
        emailAddresses: [
          { value: "Ada@Acme.example" },
          { value: "ada@acme.example" },
          { value: "ada@home.example" },
        ],
        photos: [{ url: "https://photos.example/default.png", default: true }],
        organizations: [{ name: "Acme", title: "Engineer" }],
      })
    ).toEqual({
      _tag: "Upserted",
      resourceName: "people/c1",
      profile: {
        emails: ["ada@acme.example", "ada@home.example"],
        name: "Ada",
        photoUrl: null,
        company: "Acme",
        title: "Engineer",
      },
    });
  });

  test("deleted people and people without addresses are removed", () => {
    expect(
      personChange({
        resourceName: "people/c2",
        metadata: { deleted: true },
        emailAddresses: [{ value: "x@y.example" }],
      })._tag
    ).toBe("Removed");
    expect(personChange({ resourceName: "people/c3" })._tag).toBe("Removed");
  });
});
