import type { Skill } from "./types";

/**
 * IELTS raw-score to band conversion.
 * These are the widely published Academic conversion tables (Listening and
 * Academic Reading). General Training Reading uses a different table and is
 * not used here.
 */
const LISTENING: [number, number][] = [
  [39, 9], [37, 8.5], [35, 8], [32, 7.5], [30, 7], [26, 6.5], [23, 6],
  [18, 5.5], [16, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5], [3, 2], [2, 1.5], [1, 1],
];

const ACADEMIC_READING: [number, number][] = [
  [39, 9], [37, 8.5], [35, 8], [33, 7.5], [30, 7], [27, 6.5], [23, 6],
  [19, 5.5], [15, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5], [3, 2], [2, 1.5], [1, 1],
];

export function bandFor(skill: Skill, raw: number, total: number): number {
  if (!Number.isFinite(raw) || !Number.isFinite(total) || total <= 0) return 0;
  const table = skill === "listening" ? LISTENING : ACADEMIC_READING;
  // Scale to the 40-question table if the section is shorter.
  const scaled = total === 40 ? raw : Math.round((raw / total) * 40);
  for (const [min, band] of table) if (scaled >= min) return band;
  return 0;
}

/** IELTS rounds the mean of the four sections to the nearest half band, .25 up. */
export function overallBand(bands: (number | null)[]): number | null {
  const real = bands.filter((b): b is number => typeof b === "number");
  if (real.length === 0) return null;
  const mean = real.reduce((a, b) => a + b, 0) / real.length;
  return Math.round(mean * 2) / 2;
}

export function bandLabel(band: number): string {
  if (band >= 8.5) return "Expert / very good user";
  if (band >= 8) return "Very good user";
  if (band >= 7) return "Good user";
  if (band >= 6) return "Competent user";
  if (band >= 5) return "Modest user";
  if (band >= 4) return "Limited user";
  return "Extremely limited user";
}
