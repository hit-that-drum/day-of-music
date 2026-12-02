import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { subscribeToday, todayInZone } from "@/lib/day-of-music/today";

describe("todayInZone", () => {
  // 15:30 UTC on Mar 1 is already Mar 2 in Seoul (UTC+9) and still Mar 1 in
  // New York (UTC-5, before DST starts on Mar 8).
  const now = new Date("2026-03-01T15:30:00Z");

  it("formats the calendar day in the given IANA zone", () => {
    expect(todayInZone("Asia/Seoul", now)).toBe("2026-03-02");
    expect(todayInZone("America/New_York", now)).toBe("2026-03-01");
    expect(todayInZone("UTC", now)).toBe("2026-03-01");
  });

  it("zero-pads and crosses year boundaries", () => {
    const newYearsEve = new Date("2025-12-31T20:00:00Z");
    expect(todayInZone("Asia/Seoul", newYearsEve)).toBe("2026-01-01");
    expect(todayInZone("America/Los_Angeles", newYearsEve)).toBe("2025-12-31");
  });

  it("falls back to the process zone for a missing, empty or unknown zone", () => {
    const own = todayInZone(Intl.DateTimeFormat().resolvedOptions().timeZone, now);
    expect(todayInZone(undefined, now)).toBe(own);
    expect(todayInZone("", now)).toBe(own);
    expect(todayInZone("Not/A_Zone", now)).toBe(own);
  });
});

describe("subscribeToday", () => {
  // Node has no DOM: plain event targets stand in for the page.
  let doc: EventTarget & { visibilityState: string };
  beforeEach(() => {
    vi.useFakeTimers();
    doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
    vi.stubGlobal("document", doc);
    vi.stubGlobal("window", new EventTarget());
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("lets a page left open see the new day within a minute of midnight", () => {
    vi.setSystemTime(new Date(2026, 11, 1, 23, 59, 30));
    const seen: string[] = [];
    subscribeToday(() => seen.push(todayInZone(undefined)));

    vi.advanceTimersByTime(30_000);
    expect(seen).toEqual([]);
    vi.advanceTimersByTime(30_000);
    expect(seen).toEqual(["2026-12-02"]);
  });

  // A sleeping laptop or a throttled background tab stalls the timer.
  it("looks again right away when the page comes back", () => {
    const onChange = vi.fn();
    subscribeToday(onChange);

    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new Event("pageshow"));
    expect(onChange).toHaveBeenCalledTimes(2);
    doc.visibilityState = "hidden";
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(onChange).toHaveBeenCalledTimes(2);
    doc.visibilityState = "visible";
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it("stops looking once unsubscribed", () => {
    const onChange = vi.fn();
    subscribeToday(onChange)();

    vi.advanceTimersByTime(5 * 60_000);
    window.dispatchEvent(new Event("focus"));
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(onChange).not.toHaveBeenCalled();
  });
});
