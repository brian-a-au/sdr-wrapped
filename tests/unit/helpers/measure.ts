import type { Measure } from "../../../src/render/scene.ts";

/**
 * A stand-in for the browser's text measuring: every character is 0.6 of the font size wide.
 * That is close to the real fonts on mixed text, and wider than them on small letters. The
 * browser tests check the real widths.
 */
export const measure: Measure = (text, font) => Array.from(text).length * font.size * 0.6;
