import type { MoneyRow } from "@/lib/booking";
import type { ShotList } from "@/lib/capture";
import { HELP, booking, session } from "./07-common";
import type { DevFixture } from "./registry";

// ENG-440-B B15: the 01 rental-active frames, the speaker from SkyHire out with the customer, on time. 2083:14468 is the
// rental screen (`Booking`), 2083:14562 the same body on `BookingDetails`. Every value is the frames' text: handed over
// Sat 24 Oct 10:42 am, return by Mon 26 Oct 8:00 pm, a fault reportable until Sun 25 Oct 10:42 am, the ₹3,000 deposit
// held, and the three UPI payments of Thu 22 and Fri 23 Oct. Spread into 07.ts.
// MONEY: `pay_now: null`, no `checkout_url`, no route sets `pay`; no write is listed (the interceptor answers 409).
// Never tap "Return the Bluetooth speaker", Extend or "Something doesn't work?" through to a send on a device.

const paid = (id: string, what: MoneyRow["what"], amount: string, at: string): MoneyRow => ({
  id,
  kind: "payment",
  what,
  amount,
  status: "paid",
  text: "UPI asha@okhdfc",
  expected_days_min: null,
  expected_days_max: null,
  expected_by: null,
  at,
});

const BOOKED = "2026-10-22T11:20:00Z"; // Thu 22 Oct, 4:50 pm
const RENT_PAID = "2026-10-22T11:32:00Z"; // Thu 22 Oct, 5:02 pm
const DEPOSIT_PAID = "2026-10-23T12:40:00Z"; // Fri 23 Oct, 6:10 pm
const HANDED_OVER = "2026-10-24T05:12:00Z"; // Sat 24 Oct, 10:42 am

const active = booking(
  {
    stage: "out",
    ring_state: "",
    shop: { ...booking().shop, address: "12, 4th Cross, HAL 2nd Stage" },
    return_by: "2026-10-26T14:30:00Z", // Mon 26 Oct, 8:00 pm
    report_fault_until: "2026-10-25T05:12:00Z", // Sun 25 Oct, 10:42 am: 24 hours after the handover
    payments: [
      paid("pay-1", "booking_amount", "99.00", BOOKED),
      paid("pay-2", "rent", "1551.00", RENT_PAID),
      paid("pay-3", "deposit", "3000.00", DEPOSIT_PAID),
    ],
    timeline: [
      { event: "booked", label: "Booked", at: BOOKED, by: "customer" },
      { event: "rent_paid", label: "Rent paid", at: RENT_PAID, by: "customer" },
      { event: "deposit_paid", label: "Deposit paid", at: DEPOSIT_PAID, by: "customer" },
      { event: "handed_over", label: "Handed over", at: HANDED_OVER, by: "shop" },
    ],
    // Both handover sets are in, so neither record card asks for one (the frames draw none).
    captures: { handover: { mine: true, theirs: true }, return: { mine: false, theirs: false } },
    can: ["extend", "report_fault", "get_help"],
    server_time: "2026-10-25T03:30:00Z", // Sun 25 Oct, 9:00 am: on time, inside the fault window
  },
  { booking_amount_state: "moved", deposit_state: "held" }
);

const READ = `GET /api/bookings/${active.number}/`;
// The shot list: the handover is done, but the return still takes a record, so the rental screen reads (and keeps) it.
const SHOT_LIST = `GET /api/bookings/${active.number}/shot-list/`;
const LIST: ShotList = {
  shots: ["Front", "Back", "Left side", "Right side", "Marks and wear", "Label or serial number"].map((label) => ({
    key: label.toLowerCase().replace(/ /g, "_"),
    label,
    hint: "",
  })),
  video_hint: "Switch it on and show it working.",
  included_items: ["Bluetooth speaker", "Charging cable", "Carry strap"],
  video_required: true,
  id_match_required: false,
};

export const fixtures: Record<string, DevFixture> = {
  "2083:14468": {
    route: "Booking",
    params: { number: active.number },
    responses: { [READ]: active, [SHOT_LIST]: LIST, "GET /api/help/": HELP },
    session,
  },
  "2083:14562": {
    route: "BookingDetails",
    params: { number: active.number },
    responses: { [READ]: active, [SHOT_LIST]: LIST, "GET /api/help/": HELP },
    session,
  },
};
