/**
 * Draws a scene as an SVG element for the page. Every value is set as an attribute and every
 * text through textContent, so the page's Content Security Policy has nothing to object to and
 * a name from a file can never be read as markup.
 */
import { FONT_FAMILIES, type Scene, SIZE } from "./scene.ts";

const SVG = "http://www.w3.org/2000/svg";

function make(tag: string, attributes: Record<string, string | number | null>): SVGElement {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value !== null) node.setAttribute(name, String(value));
  }
  return node;
}

export function sceneToSvg(scene: Scene): SVGElement {
  const svg = make("svg", { viewBox: `0 0 ${SIZE} ${SIZE}` });
  svg.append(make("rect", { width: SIZE, height: SIZE, fill: scene.background }));
  for (const item of scene.items) {
    if (item.kind === "shape") {
      svg.append(
        make("path", {
          d: item.d,
          fill: item.fill ?? "none",
          stroke: item.stroke,
          "stroke-width": item.stroke === null ? null : item.strokeWidth,
        }),
      );
      continue;
    }
    const text = make("text", {
      x: item.x,
      y: item.y,
      fill: item.fill,
      "font-family": FONT_FAMILIES[item.font.family],
      "font-size": item.font.size,
      "font-weight": item.font.weight,
      "letter-spacing": item.spacing === 0 ? null : item.spacing,
    });
    text.textContent = item.text;
    svg.append(text);
  }
  return svg;
}
