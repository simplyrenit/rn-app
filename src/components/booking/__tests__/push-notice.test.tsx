import { afterEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Text } from "react-native";
// @ts-ignore: no type package for it (it comes with jest-expo); the test only needs create and act.
import TestRenderer, { act } from "react-test-renderer";

// ENG-430: under a design session PushNotice never mounts the permission hook (no askOnce, no getPermissionsAsync, no
// registerDeviceSession); the line is the fixture's `design.push`. Without a session it is today's PushNotice.
let mockSession: unknown = null;
let mockParams: any;
const mockHook = jest.fn(() => ({ state: "settings", askOnce: jest.fn(async () => undefined), openSettings: jest.fn() }));

jest.mock("@/backend/ring-permission", () => ({ useRingPermission: () => mockHook() }));
jest.mock("@/dev/design-fixtures/session", () => ({ designSession: () => mockSession }));
jest.mock("@react-navigation/native", () => ({ useRoute: () => ({ params: mockParams }) }));
jest.mock("@/components/booking/parts", () => {
  const { Text: RNText } = require("react-native");
  return { Notice: ({ children }: any) => <RNText>{children}</RNText> };
});

// eslint-disable-next-line import/first
import { PushNotice } from "../push-notice";

const ASK = "Notifications are off, so we can't tell you when the owner answers. Turn them on in Settings.";
const DEADLINE = "Notifications are off, so we can't remind you before this runs out. Turn them on in Settings.";

let renderer: any;
const render = (element: React.ReactElement) => {
  act(() => {
    renderer = TestRenderer.create(element);
  });
  return renderer.root.findAllByType(Text).map((n: any) => n.props.children);
};
afterEach(() => {
  act(() => renderer?.unmount());
  mockHook.mockClear();
  mockSession = null;
  mockParams = undefined;
});

describe("PushNotice under a design session", () => {
  it("push off draws the ask line and never runs the permission hook", () => {
    mockSession = { user: {} };
    mockParams = { design: { push: "off" } };
    expect(render(<PushNotice ask />)).toEqual([ASK]);
    expect(mockHook).not.toHaveBeenCalled();
  });

  it("push off draws the deadline line", () => {
    mockSession = { user: {} };
    mockParams = { design: { push: "off" } };
    expect(render(<PushNotice deadline />)).toEqual([DEADLINE]);
    expect(mockHook).not.toHaveBeenCalled();
  });

  it("no seed draws nothing", () => {
    mockSession = { user: {} };
    expect(render(<PushNotice ask />)).toEqual([]);
    expect(mockHook).not.toHaveBeenCalled();
  });
});

describe("PushNotice without a design session", () => {
  it("reads the phone's permission as before", () => {
    mockParams = { design: { push: "off" } };
    expect(render(<PushNotice deadline />)).toEqual([DEADLINE]);
    expect(mockHook).toHaveBeenCalled();
  });
});
