import { describe, expect, it } from "vitest";
import { bandFor, bandLabel, overallBand } from "../shared/bands";

describe("bandFor", () => {
  it("maps the published listening table", () => {
    expect(bandFor("listening", 39, 40)).toBe(9);
    expect(bandFor("listening", 30, 40)).toBe(7);
    expect(bandFor("listening", 1, 40)).toBe(1);
  });
  it("maps the academic reading table", () => {
    expect(bandFor("reading", 33, 40)).toBe(7.5);
    expect(bandFor("reading", 15, 40)).toBe(5);
  });
  it("scales a shorter section to the 40-question table", () => {
    expect(bandFor("listening", 10, 20)).toBe(5.5);
  });
  it("returns 0 rather than dividing by zero", () => {
    expect(bandFor("listening", 0, 0)).toBe(0);
    expect(bandFor("reading", 5, 0)).toBe(0);
    expect(bandFor("reading", Number.NaN, 40)).toBe(0);
  });
  it("returns 0 for a score below the lowest band", () => {
    expect(bandFor("listening", 0, 40)).toBe(0);
  });
});

describe("overallBand", () => {
  it("rounds the mean to the nearest half band, .25 going up", () => {
    expect(overallBand([6.5, 6.5, 6, 6])).toBe(6.5);
    expect(overallBand([6, 6, 6, 6])).toBe(6);
  });
  it("ignores sections that were not sat", () => {
    expect(overallBand([7, null, null, null])).toBe(7);
  });
  it("returns null when nothing was sat", () => {
    expect(overallBand([null, null, null, null])).toBeNull();
    expect(overallBand([])).toBeNull();
  });
});

describe("bandLabel", () => {
  it("describes each band", () => {
    expect(bandLabel(8.5)).toBe("Expert / very good user");
    expect(bandLabel(7)).toBe("Good user");
    expect(bandLabel(0)).toBe("Extremely limited user");
  });
});
