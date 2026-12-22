import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatTime, SHOP_TIME_ZONE } from "./dateFormat";

// 16:30 UTC — в Тбилиси (UTC+4) это 20:30 того же дня.
const ORDER_AT = "2026-12-20T16:30:00.000Z";
// 21:15 UTC — в Тбилиси уже 01:15 следующего дня.
const LATE_ORDER_AT = "2026-12-20T21:15:00.000Z";

describe("dateFormat", () => {
  it("uses the shop's Georgian time zone", () => {
    expect(SHOP_TIME_ZONE).toBe("Asia/Tbilisi");
  });

  it("shows the time as it was in Georgia, not in UTC", () => {
    expect(formatTime(ORDER_AT, "ru")).toBe("20:30");
    expect(formatDateTime(ORDER_AT, "ru")).toContain("20:30");
  });

  it("moves the date to the next day when it is already past midnight in Georgia", () => {
    expect(formatDate(LATE_ORDER_AT, "ru")).toBe("21.12.2026");
    expect(formatDateTime(LATE_ORDER_AT, "ru")).toContain("21.12.2026");
  });

  it("formats in every site language without throwing", () => {
    for (const locale of ["ru", "ka", "az"] as const) {
      expect(formatTime(ORDER_AT, locale)).toMatch(/20:30/);
    }
  });
});
