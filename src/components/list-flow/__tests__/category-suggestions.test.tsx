import { describe, expect, it, jest } from "@jest/globals";
import React from "react";
// No type package for it is installed (it comes with jest-expo); the tests only need create and act.
// @ts-ignore
import TestRenderer, { act } from "react-test-renderer";

// ENG-468, layout B: the model's guesses as rows, each with its parent under the title, and "Something else".
jest.mock("@/lib/theme", () => {
  const { lightColors } = require("@/lib/design-tokens");
  return { useTheme: () => ({ color: lightColors, isDark: false }) };
});
jest.mock("@/lib/category-icons", () => ({ CategoryIcon: () => null, categoryDisplayName: (t: string) => t }));
jest.mock("react-native-heroicons/mini", () => ({ ChevronRightIcon: () => null }));
jest.mock("react-native-heroicons/outline", () => ({ MagnifyingGlassIcon: () => null }));
jest.mock("@/components/core", () => {
  const { Text: T } = require("react-native");
  return {
    Text: ({ children }: any) => <T>{children}</T>,
    usePressFeedback: () => ({ onPressIn: undefined, onPressOut: undefined, pressStyle: undefined }),
  };
});

// eslint-disable-next-line import/first
import { CategorySuggestions } from "../category-suggestions";

describe("CategorySuggestions", () => {
  it("a row per guess with its parent, each a pick; Something else browses", () => {
    const guesses = [
      { id: 7, parent: "Books", title: "Fiction" },
      { id: 8, parent: "Books", title: "Non-Fiction" },
    ];
    const onPick = jest.fn();
    const onBrowse = jest.fn();
    let r: any;
    act(() => {
      r = TestRenderer.create(<CategorySuggestions suggestions={guesses} onPick={onPick} onBrowse={onBrowse} />);
    });
    const texts = r.root.findAll((n: any) => n.type === "Text").map((n: any) => n.props.children);
    expect(texts).toEqual(["We're not sure. Pick one:", "Fiction", "Books", "Non-Fiction", "Books", "Something else"]);

    const press = (label: string) =>
      act(() => r.root.find((n: any) => n.props.accessibilityLabel === label && n.props.onPress).props.onPress());
    press("Category, Non-Fiction · Books");
    expect(onPick).toHaveBeenCalledWith(guesses[1]);
    press("Choose another category");
    expect(onBrowse).toHaveBeenCalledTimes(1);
  });
});
