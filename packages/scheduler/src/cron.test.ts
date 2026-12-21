import { describe, expect, it } from "vitest";
import { matchesCron, nextCronTime, parseCron } from "./cron.js";

describe("UTC cron parser", () => {
  it("supports lists, ranges and steps", () => {
    expect(matchesCron("*/15 9-10 * * 1-5", new Date("2026-12-21T09:30:00Z"))).toBe(true);
    expect(matchesCron("*/15 9-10 * * 1-5", new Date("2026-12-20T09:30:00Z"))).toBe(false);
  });
  it("calculates the next minute", () => {
    expect(nextCronTime("0 * * * *", new Date("2026-12-21T09:23:00Z")).toISOString()).toBe(
      "2026-12-21T10:00:00.000Z"
    );
  });
  it("rejects invalid expressions", () => {
    expect(() => parseCron("*/0 * * * *")).toThrow();
    expect(() => parseCron("* * *")).toThrow();
  });
  it("uses standard OR semantics when both day fields are restricted", () => {
    expect(matchesCron("0 0 21 * 0", new Date("2026-12-21T00:00:00Z"))).toBe(true);
  });
  it("treats stepped calendar fields as restricted", () => {
    expect(matchesCron("0 0 */2 * 0", new Date("2026-12-22T00:00:00Z"))).toBe(false);
    expect(matchesCron("0 0 */2 * 0", new Date("2026-12-27T00:00:00Z"))).toBe(true);
  });
  it("finds leap-day schedules beyond the next two years", () => {
    expect(nextCronTime("0 0 29 2 *", new Date("2025-03-01T00:00:00Z")).toISOString()).toBe(
      "2028-02-29T00:00:00.000Z"
    );
  });
});
