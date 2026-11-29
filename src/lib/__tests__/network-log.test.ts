import { describe, expect, it, jest } from "@jest/globals";
import axiosInstance, { RENIT_CLIENT, summarizeValue } from "@/lib/networkUtils";

jest.mock("@/lib/config", () => ({ GET_CATEGORIES: "", GET_REFRESH_TOKEN: "" }));
jest.mock("@/lib/auth-fns", () => ({}));

// Synthetic identities only: the PAN's digits are the 0000 block.
const body = { pan: "ABCPE0000F", gstin: "27ABCPE0000F1Z5" };

describe("the network log", () => {
  it("describes a request body by its keys", () => {
    expect(summarizeValue(body)).toEqual({ type: "object", keys: ["pan", "gstin"], totalKeys: 2 });
  });

  it("never prints a body that is already a string", () => {
    // A request retried after a token refresh carries its body as serialised JSON.
    const logged = JSON.stringify(summarizeValue(JSON.stringify(body)));
    expect(logged).not.toContain(body.pan);
    expect(logged).not.toContain(body.gstin);
    // ENG-448: a synthetic DL number (no state has ZZ) and date of birth.
    const dl = JSON.stringify(summarizeValue(JSON.stringify({ dl_number: "ZZ9920200000000", dob: "2000-01-15" })));
    expect(dl).not.toContain("ZZ9920200000000");
    expect(dl).not.toContain("2000-01-15");
  });
});

describe("the client header (unified delivery B1)", () => {
  it("sends this build's contract number on every call", () => {
    expect(RENIT_CLIENT).toBe(5);
    expect(axiosInstance.defaults.headers["X-Renit-Client"]).toBe("5");
  });
});
