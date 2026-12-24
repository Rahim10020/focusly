/**
 * @fileoverview Picture of a part of the page, for the PDF exports.
 */

import html2canvas from "html2canvas";

/** html2canvas stops on these, and the theme and Tailwind use them everywhere */
const MODERN_COLOR = /\b(?:oklch|oklab|lch|lab|color)\([^()]*\)/g;

/** The colors that html2canvas reads on every element */
const COLOR_PROPERTIES = [
  "color",
  "background-color",
  "background-image",
  "border-top-color",
  "border-right-color",
  "border-bottom-color",
  "border-left-color",
  "box-shadow",
  "text-decoration-color",
  "text-shadow",
  "-webkit-text-stroke-color",
];

/** Lets the browser itself convert a color, by painting one pixel with it */
function createColorConverter(): (color: string) => string {
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const converted = new Map<string, string>();

  return (color) => {
    if (!context) return "transparent";
    let rgba = converted.get(color);
    if (rgba === undefined) {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = "transparent";
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
      rgba = `rgba(${red}, ${green}, ${blue}, ${alpha / 255})`;
      converted.set(color, rgba);
    }
    return rgba;
  };
}

/**
 * Writes the modern colors of an element, and of all it contains, as rgba.
 */
export function replaceModernColors(
  root: HTMLElement,
  toRgba: (color: string) => string = createColorConverter(),
): void {
  const { documentElement, body, defaultView } = root.ownerDocument;
  if (!defaultView) return;

  // The background of the page is read as well
  const elements = [documentElement, body, root, ...root.querySelectorAll("*")];
  for (const element of elements as (HTMLElement | SVGElement)[]) {
    const computed = defaultView.getComputedStyle(element);
    for (const property of COLOR_PROPERTIES) {
      const value = computed.getPropertyValue(property);
      const replaced = value.replace(MODERN_COLOR, toRgba);
      if (replaced !== value) {
        element.style.setProperty(property, replaced, "important");
      }
    }
  }
}

/**
 * Draws an element of the page on a canvas. The page itself is not touched:
 * html2canvas works on a copy.
 */
export function captureElement(
  element: HTMLElement,
): Promise<HTMLCanvasElement> {
  return html2canvas(element, {
    onclone: (_document, clone) => replaceModernColors(clone),
  });
}
