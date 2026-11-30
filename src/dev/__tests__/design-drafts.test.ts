import { describe, expect, it, jest, beforeEach } from "@jest/globals";
import React from "react";
// @ts-ignore no type package (comes with jest-expo)
import TestRenderer, { act } from "react-test-renderer";
import type { CaptureDraft } from "@/lib/capture";

// ENG-434 plan §1.1: a design fixture's seeded capture record is drawn by `useCaptureDraft` and nothing else. It never
// enters the queue (so never AsyncStorage) and never reaches the uploader.
const mockUpload = jest.fn(async () => "https://bucket/x.jpg");
const mockPut = jest.fn(async () => ({}));
jest.mock("@/backend/captures", () => ({ uploadCaptureFile: mockUpload, putCapture: mockPut }));
jest.mock("expo-file-system", () => ({
  documentDirectory: "file:///docs/",
  getInfoAsync: jest.fn(async () => ({ exists: true, isDirectory: false, size: 1, modificationTime: 0 })),
  makeDirectoryAsync: jest.fn(async () => undefined),
  moveAsync: jest.fn(async () => undefined),
  deleteAsync: jest.fn(async () => undefined),
  readDirectoryAsync: jest.fn(async () => []),
}));
const mockSetItem = jest.fn(async () => undefined);
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: mockSetItem,
    removeItem: jest.fn(async () => undefined),
    getAllKeys: jest.fn(async () => []),
    multiGet: jest.fn(async () => []),
  },
}));

// eslint-disable-next-line import/first
import { captureQueue, useCaptureDraft, useCaptureDrafts } from "@/backend/capture-jobs";
// eslint-disable-next-line import/first
import { isDesignDraft, setDesignDrafts } from "@/dev/design-fixtures/drafts";

const seeded: CaptureDraft = {
  id: "RN-1:handover:owner",
  number: "RN-1",
  moment: "handover",
  side: "owner",
  forOther: false,
  list: { shots: [{ key: "front", label: "Front", hint: "" }], video_hint: "", included_items: ["Case"], id_match_required: false },
  shots: { front: { uri: "file:///design/front.jpg", taken_at: "2026-11-23T05:40:00Z", url: null } },
  video: { uri: "file:///design/video.mp4", taken_at: "2026-11-23T05:40:00Z", url: null, seconds: 14, bytes: 1 },
  checklist: [{ item: "Case", ticked: true }],
  idMatch: false,
  sealed: true,
  done: false,
  awaitingCode: false,
  error: null,
};

function read() {
  const seen: { one: CaptureDraft | null; all: CaptureDraft[] } = { one: null, all: [] };
  function Probe() {
    seen.one = useCaptureDraft("RN-1", "handover", "owner");
    seen.all = useCaptureDrafts();
    return null;
  }
  act(() => {
    TestRenderer.create(React.createElement(Probe));
  });
  return seen;
}

describe("design drafts", () => {
  beforeEach(async () => {
    setDesignDrafts(null);
    await captureQueue.init("design_test");
    jest.clearAllMocks();
  });

  it("answers useCaptureDraft while seeded, and nothing once cleared", () => {
    setDesignDrafts([seeded]);
    expect(isDesignDraft(seeded.id)).toBe(true);
    expect(read().one?.id).toBe(seeded.id);
    setDesignDrafts(null);
    expect(isDesignDraft(seeded.id)).toBe(false);
    expect(read().one).toBeNull();
  });

  it("never enters the queue, storage or the uploader, and an update on it does nothing", async () => {
    setDesignDrafts([seeded]);
    expect(read().all).toEqual([]);
    captureQueue.update(seeded.id, (d) => ({ ...d, idMatch: true }));
    captureQueue.kick();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(captureQueue.getDrafts()).toEqual([]);
    expect(read().one?.idMatch).toBe(false);
    expect(mockUpload).not.toHaveBeenCalled();
    expect(mockPut).not.toHaveBeenCalled();
    expect(mockSetItem).not.toHaveBeenCalled();
  });
});
