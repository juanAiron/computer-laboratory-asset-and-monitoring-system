import { describe, expect, it } from "vitest";
import { isValidMacAddress } from "./validation";

describe("MAC address validation", () => {
  it.each([
    "AA:BB:CC:DD:EE:FF",
    "aa:bb:cc:dd:ee:ff",
    "AA-BB-CC-DD-EE-FF",
    "AABBCCDDEEFF",
  ])("accepts supported address format %s", (value) => {
    expect(isValidMacAddress(value)).toBe(true);
  });

  it.each([
    "",
    "arbitrary text",
    "AA:BB:CC:DD:EE",
    "AA:BB-CC:DD:EE:FF",
    "AABBCCDDEEFG",
    "AA:BB:CC:DD:EE:FF:00",
  ])("rejects invalid address %s", (value) => {
    expect(isValidMacAddress(value)).toBe(false);
  });
});
