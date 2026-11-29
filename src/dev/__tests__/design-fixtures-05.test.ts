import { describe, expect, it } from "@jest/globals";
import { fixtures } from "@/dev/design-fixtures/05";
import { bookingView, idCheckCopy } from "@/lib/booking";

// The one money and KYC safety check over every 05 fixture (ENG-430 plan, Safety rules). It reads the aggregator, so each
// group's sub-file is covered once its line is in 05.ts. A listed write is served as a 200 (the success path), so the
// only write a fixture may list is the quote, which prices and writes nothing.

const QUOTE = "POST /api/bookings/quote/";
// `BookingStage` is a type only; the code's stages (lib/booking.ts).
const STAGES = ["ringing", "accepted", "confirmed", "ready", "out", "returned", "closed"];
const BOOKING_READ = /^GET \/api\/bookings\/RN-[^/]+\/$/;

// The view each `Booking` route fixture must reach (plan, "Stages are the code's real fields").
const VIEWS: Record<string, string> = {
  "2089:24809": "pay_booking_amount",
  "2089:32441": "pay_booking_amount",
  "2089:24858": "confirming",
  "2089:32490": "confirming",
  "2089:32561": "confirming",
  "2089:32636": "confirming",
  "2089:32732": "outcome",
  "2089:32824": "outcome",
};

/** Every key of every object in `body`, at any depth, with its object. */
function walk(body: unknown, visit: (key: string, value: unknown, owner: Record<string, unknown>) => void) {
  if (Array.isArray(body)) body.forEach((item) => walk(item, visit));
  else if (body && typeof body === "object") {
    for (const [key, value] of Object.entries(body)) {
      visit(key, value, body as Record<string, unknown>);
      walk(value, visit);
    }
  }
}

const entries = Object.entries(fixtures);
const frame = (id: string) => id.split(".")[0];

describe("05 design fixtures: money and KYC safety", () => {
  it("has fixtures", () => {
    expect(entries.length).toBeGreaterThan(0);
  });

  it.each(entries)("%s lists no write but the quote", (_id, fixture) => {
    for (const key of Object.keys(fixture.responses)) {
      if (!key.startsWith("GET ")) expect(key).toBe(QUOTE);
    }
  });

  it.each(entries)("%s has a session, so every unlisted read is a 404 and nothing reaches QA", (_id, fixture) => {
    expect(fixture.session?.user).toBeDefined();
    expect(fixture.session?.user.firebase_uid).toBe("");
  });

  it.each(entries)("%s never starts a payment", (_id, fixture) => {
    expect((fixture.params as { pay?: unknown } | undefined)?.pay).not.toBe(true);
    walk([fixture.params, fixture.responses], (key, value) => {
      expect(key).not.toBe("checkout_url");
      if (key === "pay_now" && value && typeof value === "object") {
        expect((value as { payment?: unknown }).payment ?? null).toBeNull();
      }
    });
  });

  it.each(entries)("%s: every booking body is a real stage on the fixed clock", (_id, fixture) => {
    for (const [key, body] of Object.entries(fixture.responses)) {
      if (!BOOKING_READ.test(key)) continue;
      const b = body as { stage?: string; server_time?: string };
      expect(STAGES).toContain(b.stage);
      expect(typeof b.server_time).toBe("string");
    }
  });

  // Loops, not it.each: these tables are empty until G3's sub-file is in 05.ts, and an empty it.each throws.
  it("every Booking route fixture reaches its booking view", () => {
    for (const [id, fixture] of entries.filter(([, f]) => f.route === "Booking")) {
      const read = Object.entries(fixture.responses).find(([key]) => BOOKING_READ.test(key));
      expect([id, Boolean(read), VIEWS[frame(id)]]).toEqual([id, true, expect.any(String)]);
      expect([id, bookingView(read![1] as Parameters<typeof bookingView>[0])]).toEqual([id, VIEWS[frame(id)]]);
    }
  });

  // The review screen's ID check card reads the quote and the KYC status read; each fixture must reach its frame's words.
  it.each([
    ["2089:27180", "Verify your ID to book", "Start ID check"],
    ["2186:31869", "Your KYC has expired", "Re-verify"],
    ["2186:31960", "Your KYC was withdrawn", "Verify again"],
  ])("%s draws the frame's ID check card", (id, title, action) => {
    for (const key of [id, `${id}.s851`]) {
      const { responses } = fixtures[key];
      const status = responses["GET /kyc/merchant/status/"] as { kyc_status: never; reason_code: string } | undefined;
      const copy = idCheckCopy(
        responses["POST /api/bookings/quote/"] as Parameters<typeof idCheckCopy>[0],
        null,
        status?.kyc_status,
        status?.reason_code ?? null
      );
      expect([key, copy?.state, copy?.title, copy && "action" in copy ? copy.action : null]).toEqual([key, "needed", title, action]);
    }
  });

  it("no 34494 fixture has its deposit overdue", () => {
    for (const [id, fixture] of entries.filter(([key]) => frame(key) === "2089:34494")) {
      for (const [key, body] of Object.entries(fixture.responses)) {
        if (!BOOKING_READ.test(key)) continue;
        const b = body as { server_time: string; money: { deposit_due_at: string } };
        expect([id, Date.parse(b.money.deposit_due_at) > Date.parse(b.server_time)]).toEqual([id, true]);
      }
    }
  });
});
