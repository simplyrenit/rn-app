import { afterEach, describe, expect, it, jest } from "@jest/globals";
import axios, { AxiosInstance, AxiosResponse } from "axios";
import fs from "fs";
import path from "path";

// ENG-440-B G3: light for every fixture and DevKit (B18), the DevKit link → slot for every 00 row (B17), and the 01
// rental-active fixtures serving every read their two screens make (B15). The country seed is in seed-guards.test.tsx,
// the arrival-window chip align in arrival-window.test.tsx.

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn() },
}));
// The app's API client is the fixture interceptor over a stand-in network, so the real fetchers build the real URLs.
let mockClient: AxiosInstance;
jest.mock("@/lib/networkUtils", () => ({
  __esModule: true,
  get default() {
    return mockClient;
  },
}));

// eslint-disable-next-line import/first
import { fetchBooking } from "@/backend/bookings";
// eslint-disable-next-line import/first
import { fetchShotList } from "@/backend/captures";
// eslint-disable-next-line import/first
import { fetchHelp } from "@/backend/help";
// eslint-disable-next-line import/first
import { activateFixture, deactivateFixture, installDesignFixtures } from "@/dev/design-fixtures/interceptor";
// eslint-disable-next-line import/first
import { FIXTURES } from "@/dev/design-fixtures/registry";
// eslint-disable-next-line import/first
import { holdKitLight, setFixtureLight, subscribeDesignLight } from "@/dev/design-fixtures/session";
// eslint-disable-next-line import/first
import { parseDevLink } from "@/dev/links";
// eslint-disable-next-line import/first
import { recordWanted } from "@/lib/capture";
// eslint-disable-next-line import/first
import { findKitVariant } from "@/screens/dev/kit";

mockClient = axios.create({
  adapter: async (config): Promise<AxiosResponse> => ({ data: "net", status: 200, statusText: "OK", headers: {}, config }),
});
installDesignFixtures(mockClient);

afterEach(() => deactivateFixture());

const light = () => {
  let on = false;
  subscribeDesignLight((value) => (on = value))();
  return on;
};

describe("B18: every fixture and DevKit draw light", () => {
  it("a session-less fixture turns light on, and off with it; an unknown frame does not", () => {
    const sessionless = Object.keys(FIXTURES).find((id) => !FIXTURES[id].session) as string;
    expect(sessionless).toBeTruthy();
    expect(light()).toBe(false);
    expect(activateFixture(sessionless)).toBe(true);
    expect(light()).toBe(true);
    deactivateFixture();
    expect(light()).toBe(false);
    expect(activateFixture("0:0")).toBe(false);
    expect(light()).toBe(false);
  });

  it("DevKit counts its mounts: the next variant mounts before the last one unmounts, and light stays on", () => {
    const first = holdKitLight();
    expect(light()).toBe(true);
    const next = holdKitLight();
    first();
    expect(light()).toBe(true);
    first(); // a second release of the same hold changes nothing
    expect(light()).toBe(true);
    next();
    expect(light()).toBe(false);
  });

  it("the two sources are independent: DevKit unmounting under a fixture, or fixture/off over DevKit", () => {
    const seen: boolean[] = [];
    const stop = subscribeDesignLight((on) => seen.push(on));
    setFixtureLight(true);
    const kit = holdKitLight();
    kit();
    expect(light()).toBe(true);
    const kit2 = holdKitLight();
    setFixtureLight(false);
    expect(light()).toBe(true);
    kit2();
    expect(light()).toBe(false);
    stop();
    // Listeners hear only real changes: off (on subscribe), on, off.
    expect(seen).toEqual([false, true, false]);
  });
});

describe("B17: kit_diff's link for every 00 row reaches a DevKit slot", () => {
  const root = path.join(__dirname, "../../../docs/renit-2.1-build");
  const rows = fs
    .readFileSync(path.join(root, "figma/index.tsv"), "utf8")
    .split("\n")
    .slice(1)
    .map((line) => line.split("\t"))
    .filter((cols) => cols[6] === "devkit");
  // kit_diff.set_of(): a variant's component set from figma/00/*.json, a standalone component itself.
  const setOf: Record<string, string> = {};
  for (const file of fs.readdirSync(path.join(root, "figma/00")).filter((f) => f.endsWith(".json"))) {
    for (const node of JSON.parse(fs.readFileSync(path.join(root, "figma/00", file), "utf8")).nodes ?? []) {
      setOf[node.id] = node.id;
      if (node.type === "COMPONENT_SET") for (const child of node.children ?? []) setOf[child.id] = node.id;
    }
  }

  it("has the 41 rows", () => expect(rows).toHaveLength(41));

  it.each(rows.map((cols) => [cols[0]]))("%s", (frameId) => {
    const set = setOf[frameId] ?? frameId;
    const url = `renit-qa://dev/kit/${set.replace(":", "-")}?variant=${frameId.replace(":", "-")}`;
    const route = parseDevLink(url);
    expect(route?.name).toBe("DevKit");
    const found = findKitVariant((route!.params as any).item, (route!.params as any).variant);
    expect(found?.kit.id).toBe(set);
    expect(found?.v.id).toBe(frameId);
  });
});

// B15, checked by hand: the routes are not rendered here, so the reads below are the ones traced from Booking/BookingDetails
// (useBooking, useShotList via recordWanted, help on press, cancel-outcome off without `can: cancel`). A new read on
// those screens is not caught; add it to this list (and the fixture) when one is added.
describe("B15: the 01 rental-active fixtures serve the traced reads", () => {
  it.each([["2083:14468"], ["2083:14562"]])("%s", async (frameId) => {
    expect(activateFixture(frameId)).toBe(true);
    const number = (FIXTURES[frameId].params as { number: string }).number;
    // Under a session an unlisted read is a 404 (thrown), so each of these fails the test if it is not served.
    const booking = await fetchBooking(number);
    expect(booking).toMatchObject({ stage: "out", number });
    expect((await fetchHelp(number)).desk?.text).toBe("Every day, 8 am to midnight");
    // Records reads the shot list while a record can still be taken; for `out` it can.
    expect(recordWanted("handover", booking)).toBe(true);
    expect((await fetchShotList(number)).shots.length).toBeGreaterThan(0);
    // No cancel, so booking-details' cancel-outcome query stays disabled.
    expect(booking.can).not.toContain("cancel");
    // The control: anything else is refused.
    await expect(mockClient.get(`/api/bookings/${number}/captures/`)).rejects.toMatchObject({ response: { status: 404 } });
  });
});
