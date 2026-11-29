import { describe, expect, it } from "@jest/globals";
import { PushRoute, pushRoute } from "../push-routes";

const numberOf = (route: PushRoute | null) => (route && "number" in route ? route.number : undefined);

const push = (type: string, over: Record<string, unknown> = {}) => ({
  type,
  booking: "RN-24831",
  role: "customer",
  ...over,
});

describe("pushRoute", () => {
  it("opens the booking for every customer type the contract lists", () => {
    for (const type of [
      "accepted",
      "refused",
      "no_answer",
      "rent_reminder",
      "lapsed",
      "confirmed",
      "window",
      "ready",
      "cancelled",
      "started",
      "returned",
      "closed",
      "late",
      "return_reminder",
      "return_due",
      "refund",
      "claim",
    ]) {
      expect(pushRoute(push(type))).toEqual({ screen: "Booking", number: "RN-24831" });
    }
  });

  it("opens the deposit screen for the two deposit pushes (ENG-222)", () => {
    for (const type of ["deposit_ask", "deposit_reminder"]) {
      expect(pushRoute(push(type))).toEqual({ screen: "BookingDeposit", number: "RN-24831" });
    }
    // Without a booking number there is nowhere to go.
    expect(pushRoute(push("deposit_ask", { booking: null }))).toBeNull();
  });

  it("opens the booking, which is the day-of screen then, for `ready` and a preset tap", () => {
    expect(pushRoute(push("ready"))).toEqual({ screen: "Booking", number: "RN-24831" });
    expect(pushRoute(push("window", { what: "status", status: "i_am_here" }))).toEqual({ screen: "Booking", number: "RN-24831" });
  });

  it("reads the extra fields of a type without needing them", () => {
    expect(numberOf(pushRoute(push("refused", { reason: "not_available" })))).toBe("RN-24831");
    expect(numberOf(pushRoute(push("window", { what: "request" })))).toBe("RN-24831");
    expect(numberOf(pushRoute(push("refund", { amount: "99.00", destination: "UPI asha@okhdfcbank" })))).toBe("RN-24831");
  });

  it("ignores a type this build does not know", () => {
    expect(pushRoute(push("something_new"))).toBeNull();
  });

  it("opens the ring on a `ring` push, with the request it carried", () => {
    const ring = {
      number: "RN-24831",
      product: { name: "PRO_8fk2Lq", title: "Sony PS5", cover_image: null },
      first_day: "2026-10-24",
      last_day: "2026-10-26",
      days: 3,
      delivery_mode: "pickup",
      customer: { first_name: "Aarav", last_initial: "M", id_checked: true, rentals_completed: 3, area: "Andheri East", distance_km: "3.2" },
      units: { in_use: 2, quantity: 5 },
      you_earn: "1830.00",
    };
    const route = pushRoute(push("ring", { role: "owner", ring }));
    expect(route).toMatchObject({ screen: "ShopRing", number: "RN-24831", ended: false });
    expect(route?.screen === "ShopRing" && route.ring?.you_earn).toBe("1830.00");
    // The same, with the ring as text.
    const asText = pushRoute(push("ring", { role: "owner", ring: JSON.stringify(ring) }));
    expect(asText?.screen === "ShopRing" && asText.ring?.product.title).toBe("Sony PS5");
  });

  it("still opens the ring for a `ring` whose ring object is missing or broken: the screen reads the server", () => {
    expect(pushRoute(push("ring", { role: "owner" }))).toEqual({ screen: "ShopRing", number: "RN-24831", ring: null, ended: false, end: null });
    expect(pushRoute(push("ring", { role: "owner", ring: { number: "RN-1" } }))).toMatchObject({ ring: null });
    // Nothing to open without a number from either place.
    expect(pushRoute(push("ring", { role: "owner", booking: null, ring: { number: "RN-9" } }))).toBeNull();
  });

  it("does not drop a ring that left out the role: only a customer's copy is not the shop's", () => {
    const { role: _role, ...noRole } = push("ring");
    expect(pushRoute(noRole)).toMatchObject({ screen: "ShopRing", number: "RN-24831" });
    expect(pushRoute(push("ring", { role: "customer" }))).toBeNull();
  });

  it("`ring_ended` closes the ring: it only says the request is over", () => {
    expect(
      pushRoute(push("ring_ended", { role: "owner", outcome: "accepted", answered_via: "dashboard", session_id: 31 }))
    ).toEqual({
      screen: "ShopRing",
      number: "RN-24831",
      ring: null,
      ended: true,
      end: { outcome: "accepted", answered_via: "dashboard", device_name: null, answered_at: null, session_id: 31 },
    });
    // One that does not say how it ended still closes the ring: the screen reads the server.
    expect(pushRoute(push("ring_ended", { role: "owner" }))).toMatchObject({ ended: true, end: null });
  });

  it("opens the shop's page for every owner type that is about one booking", () => {
    for (const type of ["lapsed", "confirmed", "window", "deposit_paid", "cancelled", "started", "returned", "closed", "claim"]) {
      expect(pushRoute(push(type, { role: "owner" }))).toEqual({ screen: "ShopBooking", number: "RN-24831" });
    }
    // The same type to the customer opens their own booking.
    expect(pushRoute(push("confirmed", { role: "customer" }))).toEqual({ screen: "Booking", number: "RN-24831" });
  });

  it("sends the owner's other types where the contract says", () => {
    expect(pushRoute(push("shop_closed", { role: "owner", booking: null, reason: "missed_requests" }))).toEqual({ screen: "ShopToday" });
    expect(pushRoute(push("bank_account", { role: "owner", booking: null, status: "verified" }))).toEqual({ screen: "BankAccount" });
    expect(pushRoute(push("product_checked", { role: "owner", booking: null, live: 3, flagged: 1 }))).toEqual({ screen: "myProducts" });
  });

  it("opens Profile when the admin approves or rejects the merchant (ENG-271)", () => {
    for (const status of ["approved", "rejected"]) {
      expect(pushRoute(push("merchant_approval", { role: "owner", booking: null, status }))).toEqual({ screen: "Profile" });
    }
  });

  it("opens the verification status for a kyc_status push, which carries no role or booking (ENG-72)", () => {
    expect(pushRoute({ type: "kyc_status", kyc_status: "verified", case_ref: "kyc_01" })).toEqual({ screen: "KycStatus" });
    expect(pushRoute(push("kyc_status", { role: "owner", booking: null }))).toEqual({ screen: "KycStatus" });
    // ENG-448: a driving licence decision opens the licence screen.
    expect(pushRoute({ type: "kyc_status", kyc_status: "verified", dl_state: "approved" })).toEqual({
      screen: "KycDrivingLicence",
    });
  });

  it("has no phone screen for a payout, and ignores an owner type it does not know", () => {
    expect(pushRoute(push("payout", { role: "owner", booking: null, payout: "pout_1", amount: "1830.00" }))).toBeNull();
    expect(pushRoute(push("something_new", { role: "owner" }))).toBeNull();
  });

  it("does not guess the role of a push that has none", () => {
    const { role: _role, ...noRole } = push("confirmed");
    expect(pushRoute(noRole)).toBeNull();
  });

  it("opens nothing without a booking number", () => {
    expect(pushRoute(push("accepted", { booking: null }))).toBeNull();
    expect(pushRoute(push("accepted", { booking: "" }))).toBeNull();
  });

  it("ignores a chat push and anything that is not a booking push", () => {
    expect(pushRoute({ conversationId: "abc" })).toBeNull();
    expect(pushRoute(null)).toBeNull();
    expect(pushRoute(undefined)).toBeNull();
    expect(pushRoute("accepted")).toBeNull();
  });
  it("opens the claim itself when a `claim` push names one (ENG-252, ENG-253)", () => {
    expect(pushRoute(push("claim", { role: "customer", claim: 12 }))).toEqual({
      screen: "Claim",
      id: 12,
      number: "RN-24831",
      role: "customer",
    });
    expect(pushRoute(push("claim", { role: "owner", claim: 12 }))).toEqual({ screen: "Claim", id: 12, number: "RN-24831", role: "owner" });
    // An id sent as text still opens it.
    expect(pushRoute(push("claim", { role: "customer", claim: "12" }))).toMatchObject({ screen: "Claim", id: 12 });
  });

  it("falls back to the booking when a `claim` push names no claim it can read", () => {
    for (const claim of [undefined, null, 0, -3, 1.5, "x", "12a", {}, []]) {
      expect(pushRoute(push("claim", { role: "customer", claim }))).toEqual({ screen: "Booking", number: "RN-24831" });
      expect(pushRoute(push("claim", { role: "owner", claim }))).toEqual({ screen: "ShopBooking", number: "RN-24831" });
    }
    // With no booking there is nowhere behind the claim to put it.
    expect(pushRoute(push("claim", { role: "owner", booking: null, claim: 12 }))).toBeNull();
    expect(pushRoute(push("claim", { role: "customer", booking: null, claim: 12 }))).toBeNull();
  });

  it("opens the shop's handover when the customer taps a preset button on the day (ENG-223)", () => {
    const owner = (over: Record<string, unknown>) => pushRoute(push("window", { role: "owner", ...over }));
    expect(owner({ what: "status", status: "on_my_way" })).toEqual({ screen: "ShopHandover", number: "RN-24831" });
    // Anything else about the window is the booking's page.
    for (const what of ["set", "request", "answer"]) {
      expect(owner({ what })).toEqual({ screen: "ShopBooking", number: "RN-24831" });
    }
    expect(owner({})).toEqual({ screen: "ShopBooking", number: "RN-24831" });
    expect(owner({ what: "status", booking: null })).toBeNull();
  });

  it("routes monthly billing (ENG-282): the customer's to the booking, the shop's to its booking page", () => {
    for (const type of ["period_link", "period_due", "period_overdue", "period_lapsed", "end_early", "period_reopened"]) {
      expect(pushRoute(push(type))).toEqual({ screen: "Booking", number: "RN-24831" });
    }
    for (const type of ["owner_period_overdue", "period_paid", "period_lapsed", "owner_end_early"]) {
      expect(pushRoute(push(type, { role: "owner" }))).toEqual({ screen: "ShopBooking", number: "RN-24831" });
      expect(pushRoute(push(type, { role: "owner", booking: null }))).toBeNull();
    }
  });
});
