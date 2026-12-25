import { COMMITTEE } from "./curves.ts";

// For the built-in run only. Imported runs keep their own names.
const FRIENDLY: Record<string, string> = {
  "Word LR": "Word patterns",
  "Char LR": "Letter patterns",
  Bayes: "Word counts (Naive Bayes)",
  [COMMITTEE]: "Committee",
};
export const nameOf = (id: string) => FRIENDLY[id] ?? id;
/**
 * Two decimals, rounded down, so 0.4988 never reads as having reached 0.50.
 * The tiny addition is for exact hundredths: 0.57 * 100 is 56.99999999999999 in floating point.
 */
export const belowCutoff = (x: number) => (Math.floor(x * 100 + 1e-9) / 100).toFixed(2);
export const percent = (x: number) => (x * 100).toFixed(1) + "%";
export const count = (n: number, one: string, many = one + "s") =>
  n.toLocaleString("en-GB") + " " + (n === 1 ? one : many);
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven"];
export const inWords = (n: number) => WORDS[n] ?? String(n);
export const REPO = "https://github.com/AshabaJasper/quorumbench";
