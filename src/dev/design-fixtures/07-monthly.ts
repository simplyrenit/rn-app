import type { EndEarlyQuote } from "@/lib/billing";
import type { BookingCustomer, PeriodState, RentPeriod } from "@/lib/booking";
import { HELP, booking, session } from "./07-common";
import type { DevFixture } from "./registry";

// ENG-432 G3: extend (2089:29085), Rent/Notice due (29373, 29436, 29499, 29562) and the end-early sheet (22073, 29135,
// 29262). Every state is the code's own fields; the seeds only pick the extra days and open the sheet.
// MONEY and SAFETY: every body has `pay_now: null` and no `checkout_url`, no period carries a pay link, and no write is
// listed (`periods/*/pay/`, the `end-early/` POST get the interceptor's 409). Never tap "Pay ₹…", "Pay ₹1,800 and end
// the rental", "End the rental on …" or "See the price" on a device.

/** An IST wall-clock time as the server's ISO instant. */
const ist = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+05:30`).toISOString();

// ---- Extend (2089:29085): the 05/06 speaker, out, last day Mon 26 Oct; the seed picks "3 days" -----------------------

const speaker = booking({ stage: "out", ring_state: "", can: ["extend", "get_help"], server_time: ist("2026-10-24", "10:00") });

// ---- The monthly fridge: CoolRent's LG 190 L, 6 months from Fri 25 Sep, 3-month minimum, collected by the shop -------

const FRIDGE = "RN-24907";
const READ = `GET /api/bookings/${FRIDGE}/`;

const MONTHS: [string, string][] = [
  ["2026-09-25", "2026-10-24"],
  ["2026-10-25", "2026-11-24"],
  ["2026-11-25", "2026-12-24"],
  ["2026-12-25", "2027-01-24"],
  ["2027-01-25", "2027-02-24"],
  ["2027-02-25", "2027-03-24"],
];

const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Month `n` (1-based) in `state`: linked 3 days before it starts, due on its first day, 3 days' grace. */
const month = (n: number, state: PeriodState, paidAt: string | null = null): RentPeriod => {
  const [first, last] = MONTHS[n - 1];
  const linked = n > 1 && state !== "upcoming" ? addDays(first, -3) : null;
  return {
    booking: FRIDGE,
    n,
    label: `Month ${n}`,
    kind: "rent",
    first_day: first,
    last_day: last,
    amount: "1800.00",
    rent: "1800.00",
    state,
    link_on: n > 1 ? addDays(first, -3) : null,
    pay_by: n > 1 ? first : null,
    grace_ends: n > 1 ? addDays(first, 3) : null,
    paid_at: paidAt,
    linked_at: linked ? ist(linked, "09:00") : null,
  };
};

const paid = (n: number) => month(n, "paid", ist(MONTHS[n - 1][0], "11:00"));

const fridge = (now: string, periods: RentPeriod[]): BookingCustomer =>
  booking(
    {
      number: FRIDGE,
      stage: "out",
      ring_state: "",
      product: { ...booking().product, name: "lg-190l-refrigerator-coolrent", title: "LG 190 L refrigerator" },
      shop: { ...booking().shop, name: "CoolRent Appliances" },
      first_day: MONTHS[0][0],
      last_day: MONTHS[5][1],
      days: 181,
      delivery_mode: "owner_delivery",
      return_by: ist(MONTHS[5][1], "20:00"),
      can: ["extend", "end_early", "pay_period", "get_help"],
      server_time: now,
    },
    {
      billing: "monthly",
      periods,
      rate: "60.00",
      plan: { unit: "month", price: "1800.00", min: 3 },
      rent: "10800.00",
      total: "10800.00",
      deposit_state: "held",
    }
  );

const payPeriod = (body: BookingCustomer, n: number): DevFixture => ({
  route: "PayPeriod",
  params: { number: FRIDGE, n },
  responses: { [READ]: body, "GET /api/help/": HELP },
  session,
});

const later = [month(4, "upcoming"), month(5, "upcoming"), month(6, "upcoming")];

// Notice due (29499): ending early inside the minimum, Thu 5 Nov; the notice month was sent Fri 30 Oct.
const NOTICE: RentPeriod = {
  ...month(3, "due"),
  n: 7,
  label: "Notice month",
  kind: "notice",
  first_day: "2026-11-05",
  last_day: "2026-11-05",
  link_on: "2026-10-30",
  pay_by: "2026-11-05",
  grace_ends: "2026-11-05",
  linked_at: ist("2026-10-30", "09:00"),
};
const dropped = [3, 4, 5, 6].map((n) => month(n, "dropped"));

// ---- End early: the sheet over the rental screen, opened by the `endEarly` seed -------------------------------------

const inMonth2 = fridge(ist("2026-11-02", "10:00"), [paid(1), paid(2), month(3, "upcoming"), ...later]);

/** 22073: month 2 of a 3-month minimum, ending Thu 5 Nov costs the notice month. */
const noticeOwed: EndEarlyQuote = {
  day: "2026-11-05",
  earliest: "2026-11-02",
  latest: "2026-11-24",
  inside_minimum: true,
  notice: "1800.00",
  notice_paid_by: null,
  current: { label: "Month 2", last_day: "2026-11-24" },
  cancelled: { from: "Month 3", to: "Month 6" },
  refund: "0.00",
  pay_now: "1800.00",
};

/** 29135: month 4, minimum over, month 5 already paid and given back; ending Mon 4 Jan. */
const minimumOver: EndEarlyQuote = {
  day: "2027-01-04",
  earliest: "2027-01-04",
  latest: "2027-01-24",
  inside_minimum: false,
  notice: "0.00",
  notice_paid_by: null,
  current: { label: "Month 4", last_day: "2027-01-24" },
  cancelled: { from: "Month 5", to: "Month 6" },
  refund: "1800.00",
  pay_now: "0.00",
};
const inMonth4 = fridge(ist("2027-01-04", "09:00"), [paid(1), paid(2), paid(3), paid(4), paid(5), month(6, "upcoming")]);

const endEarly = (body: BookingCustomer, seed: true | "failed", quote?: EndEarlyQuote): DevFixture => ({
  route: "Booking",
  params: { number: FRIDGE, design: { endEarly: seed } },
  responses: { [READ]: body, "GET /api/help/": HELP, ...(quote ? { [`GET /api/bookings/${FRIDGE}/end-early/`]: quote } : {}) },
  session,
});

export const fixtures: Record<string, DevFixture> = {
  "2089:29085": {
    route: "BookingExtend",
    params: { number: speaker.number, design: { extra: 3 } },
    responses: { [`GET /api/bookings/${speaker.number}/`]: speaker, "GET /api/help/": HELP },
    session,
  },
  // Rent due: month 3, sent Sun 22 Nov, due Wed 25 Nov; the clock is Mon 23 Nov.
  "2089:29373": payPeriod(fridge(ist("2026-11-23", "10:00"), [paid(1), paid(2), month(3, "due"), ...later]), 3),
  // Overdue: Fri 27 Nov, inside the grace to Sat 28 Nov.
  "2089:29436": payPeriod(fridge(ist("2026-11-27", "10:00"), [paid(1), paid(2), month(3, "overdue"), ...later]), 3),
  "2089:29499": payPeriod(fridge(ist("2026-11-02", "10:00"), [paid(1), paid(2), ...dropped, NOTICE]), 7),
  // Paid Tue 24 Nov, the evening after it was sent.
  "2089:29562": payPeriod(
    fridge(ist("2026-11-24", "18:00"), [paid(1), paid(2), month(3, "paid", ist("2026-11-24", "11:00")), ...later]),
    3
  ),
  "2089:22073": endEarly(inMonth2, true, noticeOwed),
  "2089:29135": endEarly(inMonth4, true, minimumOver),
  // The failed quote: the seed opens the sheet on it without asking (a network failure is not servable).
  "2089:29262": endEarly(inMonth2, "failed"),
};
