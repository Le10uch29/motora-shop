import { describe, expect, it } from "vitest";
import { isNewArrival, isUnseenRestock } from "./restock";

const RESTOCKED = "2026-12-20T10:00:00.000Z";
const SEEN = "2026-12-25T10:00:00.000Z";
const at = (iso: string) => Date.parse(iso);

describe("isNewArrival", () => {
  it("is off while the product has not been restocked", () => {
    expect(isNewArrival({ restockedAt: null, seenAt: null }, at(SEEN))).toBe(false);
  });

  it("stays on however long the restock goes unseen", () => {
    expect(isNewArrival({ restockedAt: RESTOCKED, seenAt: null }, at("2027-06-01T00:00:00Z"))).toBe(true);
  });

  it("stays on for 24 hours after it was seen", () => {
    expect(isNewArrival({ restockedAt: RESTOCKED, seenAt: SEEN }, at("2026-12-26T09:59:59Z"))).toBe(true);
  });

  it("goes off once 24 hours have passed since it was seen", () => {
    expect(isNewArrival({ restockedAt: RESTOCKED, seenAt: SEEN }, at("2026-12-26T10:00:00Z"))).toBe(false);
  });
});

describe("isUnseenRestock", () => {
  it("counts only restocks the customer has not looked at", () => {
    expect(isUnseenRestock({ restockedAt: RESTOCKED, seenAt: null })).toBe(true);
    expect(isUnseenRestock({ restockedAt: RESTOCKED, seenAt: SEEN })).toBe(false);
    expect(isUnseenRestock({ restockedAt: null, seenAt: null })).toBe(false);
  });
});
