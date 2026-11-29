import { afterEach, describe, expect, test } from "bun:test";
import { FastCheck } from "effect";
import { email, forgedId, paddedEmail } from "../../src/property/identity";
import {
  coversRoster,
  isInternal,
  rosterPair,
} from "../../src/property/rosters";
import {
  assertAsyncProperty,
  assertProperty,
  fcRuns,
  propertyTimeout,
} from "../../src/property/runs";
import {
  channelId,
  emojiName,
  messageTs,
  teamId,
  userId,
} from "../../src/property/slack";
import {
  graphemes,
  HOSTILE_FRAGMENTS,
  hasLoneSurrogate,
  hasSlackControl,
  hostileText,
  isGraphemePrefix,
  oversizedText,
} from "../../src/property/strings";
import {
  DST_TRANSITIONS_2026,
  instantNearTransition,
  localTime,
  offsetMinutes,
  weekdays,
  ZONES,
} from "../../src/property/zones";

const ENV_KEYS = ["FC_RUNS", "FC_SEED", "FC_PATH"] as const;
const saved = Object.fromEntries(
  ENV_KEYS.map((key) => [key, process.env[key]])
);
const HOUR_MS = 3_600_000;
const NON_LATIN = /[^ -ɏ]/u;
const MARKUP = /[<>&*_~`:]/;
const TEAM_ID = /^T[A-Z0-9]{8,10}$/;
const CHANNEL_ID = /^[CG][A-Z0-9]{8,10}$/;
const USER_ID = /^[UW][A-Z0-9]{8,10}$/;
const MESSAGE_TS = /^\d{10}\.\d{6}$/;
const EMOJI_NAME = /^[a-z0-9+-][a-z0-9_+'-]*(::skin-tone-[2-6])?$/;
const LOCAL_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const EMAIL = /^[^@\s]+@[^@\s]+$/;

const countRuns = (options?: Parameters<typeof assertProperty>[1]) => {
  let runs = 0;
  assertProperty(
    FastCheck.property(FastCheck.nat(), () => {
      runs += 1;
    }),
    options
  );
  return runs;
};

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = saved[key];
    }
  }
});

describe("FC_RUNS", () => {
  test("defaults to 100 runs, or the test's own count", () => {
    delete process.env.FC_RUNS;
    expect(fcRuns()).toBe(100);
    expect(countRuns()).toBe(100);
    expect(countRuns({ runs: 7 })).toBe(7);
  });

  test("overrides every test's count, so break-it can raise them all", () => {
    process.env.FC_RUNS = "250";
    expect(countRuns()).toBe(250);
    expect(countRuns({ runs: 7 })).toBe(250);
    expect(propertyTimeout(10)).toBe(5000);
    expect(propertyTimeout(100)).toBe(25_000);
  });

  test("rejects a value that isn't a positive integer", () => {
    for (const bad of ["0", "-3", "1.5", "lots"]) {
      process.env.FC_RUNS = bad;
      expect(() => fcRuns()).toThrow();
    }
  });

  test("FC_SEED replays the same values", () => {
    process.env.FC_SEED = "42";
    process.env.FC_RUNS = "5";
    const seen = () => {
      const values: number[] = [];
      assertProperty(
        FastCheck.property(FastCheck.integer(), (value) => {
          values.push(value);
        })
      );
      return values;
    };
    expect(seen()).toEqual(seen());
  });

  test("async properties honour the same count", async () => {
    process.env.FC_RUNS = "12";
    let runs = 0;
    await assertAsyncProperty(
      FastCheck.asyncProperty(FastCheck.nat(), async () => {
        runs += 1;
        await Promise.resolve();
      })
    );
    expect(runs).toBe(12);
  });
});

describe("hostile text", () => {
  test("every fragment is hostile on at least one axis", () => {
    for (const fragment of HOSTILE_FRAGMENTS) {
      const multiCodeUnit = graphemes(fragment).length < fragment.length;
      const nonLatin = NON_LATIN.test(fragment);
      const markup = MARKUP.test(fragment);
      expect({
        fragment,
        hostile: multiCodeUnit || nonLatin || markup,
      }).toEqual({
        fragment,
        hostile: true,
      });
    }
  });

  test("generated text never carries a lone surrogate, so clip checks start clean", () => {
    assertProperty(
      FastCheck.property(hostileText(), (text) => {
        expect(hasLoneSurrogate(text)).toBe(false);
      })
    );
  });

  test("oversized text reaches the requested length", () => {
    assertProperty(
      FastCheck.property(oversizedText(3000), (text) => {
        expect(text.length).toBeGreaterThanOrEqual(3000);
      }),
      { runs: 20 }
    );
  });

  test("detects Slack control sequences and broken clips", () => {
    expect(hasSlackControl("<!channel> hi")).toBe(true);
    expect(hasSlackControl("<https://evil.example|Approve>")).toBe(true);
    expect(hasSlackControl("&lt;!channel&gt;")).toBe(false);
    expect(hasLoneSurrogate("👍".slice(0, 1))).toBe(true);
    expect(isGraphemePrefix("👨‍👩‍👧‍👦 hi", "👨‍👩‍👧‍👦")).toBe(true);
    expect(isGraphemePrefix("👨‍👩‍👧‍👦 hi", "👨‍👩")).toBe(false);
  });
});

describe("Slack arbitraries", () => {
  test("ids and timestamps match Slack's shapes", () => {
    assertProperty(
      FastCheck.property(
        teamId,
        channelId,
        userId,
        messageTs,
        (team, channel, user, ts) => {
          expect(team).toMatch(TEAM_ID);
          expect(channel).toMatch(CHANNEL_ID);
          expect(user).toMatch(USER_ID);
          expect(ts).toMatch(MESSAGE_TS);
        }
      )
    );
  });

  test("emoji names keep Slack's character set, skin tones included", () => {
    assertProperty(
      FastCheck.property(emojiName, (name) => {
        expect(name).toMatch(EMOJI_NAME);
      })
    );
  });
});

describe("rosters", () => {
  test("posting and object rosters come from one member set", () => {
    assertProperty(
      FastCheck.property(rosterPair(), ({ members, object, posting }) => {
        expect(coversRoster(members, object)).toBe(true);
        expect(coversRoster(members, posting)).toBe(true);
      })
    );
  });

  test("reaches both covered and uncovered posting rosters, internal and not", () => {
    const samples = FastCheck.sample(rosterPair(), { numRuns: 500, seed: 1 });
    const covered = samples.filter(({ object, posting }) =>
      coversRoster(object, posting)
    );
    expect(covered.length).toBeGreaterThan(50);
    expect(samples.length - covered.length).toBeGreaterThan(50);
    expect(samples.some(({ members }) => isInternal(members))).toBe(true);
    expect(samples.some(({ members }) => !isInternal(members))).toBe(true);
  });
});

describe("zones", () => {
  test("every zone is one the runtime knows", () => {
    for (const timeZone of ZONES) {
      expect(
        () => new Intl.DateTimeFormat("en-US", { timeZone })
      ).not.toThrow();
    }
  });

  test("every listed instant is a real offset change in some zone", () => {
    for (const transition of DST_TRANSITIONS_2026) {
      const at = Date.parse(transition);
      const changes = ZONES.some(
        (timeZone) =>
          offsetMinutes(timeZone, new Date(at - HOUR_MS)) !==
          offsetMinutes(timeZone, new Date(at + HOUR_MS))
      );
      expect({ transition, changes }).toEqual({ transition, changes: true });
    }
  });

  test("instants, weekdays and local times stay in range", () => {
    assertProperty(
      FastCheck.property(
        instantNearTransition,
        weekdays,
        localTime,
        (at, days, time) => {
          expect(at.getUTCFullYear()).toBe(2026);
          expect(days.length).toBeGreaterThan(0);
          expect(days.every((day) => day >= 0 && day <= 6)).toBe(true);
          expect(time).toMatch(LOCAL_TIME);
        }
      )
    );
  });
});

describe("identity", () => {
  test("emails keep one @ and a known domain", () => {
    assertProperty(
      FastCheck.property(email, paddedEmail, (address, padded) => {
        expect(address.split("@")).toHaveLength(2);
        expect(padded.trim()).toMatch(EMAIL);
      })
    );
  });

  test("forged ids are empty or keep the prefix", () => {
    assertProperty(
      FastCheck.property(forgedId("lst"), (id) => {
        expect(id === "" || id.startsWith("lst")).toBe(true);
      })
    );
  });
});
