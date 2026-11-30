import { expect, it, jest } from "@jest/globals";

jest.mock("@/components/core", () => ({ Text: () => null }));
jest.mock("@/lib/category-icons", () => ({ CategoryIcon: () => null }));
jest.mock("@/lib/theme", () => ({ useTheme: () => ({}) }));
jest.mock("@/lib/types", () => ({ useTypedNavigation: () => ({}) }));
// eslint-disable-next-line import/first
import { tileRows } from "../category-tile";

const rows = (label: string) => tileRows(label).map((row) => `${row.text}:${row.lines}`);

it.each([
  ["Electronic Accessories", ["Electronic:1", "Accessories:1"]],
  ["Construction Equipment", ["Construction:1", "Equipment:1"]],
  ["Microphone (Mic)", ["Microphone:1", "(Mic):1"]],
  ["Car & Bike Accessories", ["Car & Bike:1", "Accessories:1"]],
  ["Wi-Fi & Networking", ["Wi-Fi &:1", "Networking:1"]],
  ["Surveying & Measuring Instruments", ["Surveying & Measuring:2", "Instruments:1"]],
  ["Presentation & Conference Gear", ["Presentation:1", "& Conference:1", "Gear:1"]],
  ["Mountaineering", ["Mountaineering:1"]],
])("%s: a long word has a one-line row of its own", (label, expected) => {
  expect(rows(label)).toEqual(expected);
});

it("short words wrap in one row; a hyphen is a break; one short word is one line", () => {
  expect(rows("Display & LED Wall")).toEqual(["Display & LED Wall:3"]);
  expect(rows("Walkie-Talkie")).toEqual(["Walkie-Talkie:3"]);
  expect(rows("Phone")).toEqual(["Phone:1"]);
});
