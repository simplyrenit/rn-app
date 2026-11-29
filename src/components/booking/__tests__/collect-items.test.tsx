import { afterEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
// @ts-ignore: no type package for it (it comes with jest-expo); the test only needs create and act.
import TestRenderer, { act } from "react-test-renderer";

// ENG-431 G2, plan "Dev seams": `design.ticks` (06 2089:35964 / 36846) is only `useItemTicks`' first draft. It never
// sends (`received/`) and never remembers (`rememberTicks` outlives the fixture and reaches the rental screen). Each
// seeded case is paired with the unseeded one, and a release build (`__DEV__` false) ignores the seed.
const mockPost = jest.fn(async () => ({ got: [], not_here: [] }));
jest.mock("@/backend/handover", () => ({ postReceived: (...args: unknown[]) => mockPost(...(args as [])) }));
jest.mock("@/backend/bookings", () => ({ bookingQueryKey: (number: string) => ["booking", number] }));
jest.mock("react-query", () => ({ useQueryClient: () => ({ invalidateQueries: jest.fn(), setQueryData: jest.fn() }) }));
jest.mock("@react-native-async-storage/async-storage", () => require("@react-native-async-storage/async-storage/jest/async-storage-mock"));
jest.mock("@/lib/events", () => ({ track: jest.fn() }));
jest.mock("@/lib/toast", () => ({ toast: { error: jest.fn() } }));

// eslint-disable-next-line import/first
import { useItemTicks } from "@/components/booking/collect-items";
// eslint-disable-next-line import/first
import { fixtures } from "@/dev/design-fixtures/06-dayof";
// eslint-disable-next-line import/first
import { rememberedTicks } from "@/lib/booking-lines";

const basket = fixtures["2089:35964"].responses["GET /api/bookings/RN-24921/"] as any;
const seed = (fixtures["2089:35964"].params as any).design.ticks;

let seen: ReturnType<typeof useItemTicks> | null = null;
function Probe({ ticks }: { ticks?: Record<number, "got" | "not_here"> }) {
  seen = useItemTicks(basket, new Date(basket.server_time), ticks);
  return null;
}
let renderer: any;
const render = (ticks?: Record<number, "got" | "not_here">) =>
  act(() => {
    renderer = TestRenderer.create(<Probe ticks={ticks} />);
  });
afterEach(() => {
  act(() => renderer?.unmount());
  (global as any).__DEV__ = true;
  mockPost.mockClear();
});

describe("useItemTicks design seed", () => {
  it("seeded: the PS5 starts ticked Got it, 1 of 3, and nothing is sent or remembered", () => {
    render(seed);
    expect(seen!.ticks).toEqual({ 1: "got" });
    expect(seen!.done).toBe(false);
    expect(seen!.posted).toBeNull();
    expect(mockPost).not.toHaveBeenCalled();
    expect(rememberedTicks(basket.number)).toBeNull();
  });

  it("unseeded: no ticks", () => {
    render();
    expect(seen!.ticks).toEqual({});
  });

  it("release build: the seed is ignored", () => {
    (global as any).__DEV__ = false;
    render(seed);
    expect(seen!.ticks).toEqual({});
  });

  it("a seed of every item still sends nothing", () => {
    render({ 1: "got", 2: "got", 3: "got" });
    expect(seen!.done).toBe(true);
    expect(mockPost).not.toHaveBeenCalled();
    expect(rememberedTicks(basket.number)).toBeNull();
  });
});
