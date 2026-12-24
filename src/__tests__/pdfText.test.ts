import { afterEach, describe, expect, it, vi } from "vitest";
import jsPDF from "jspdf";
import { replaceModernColors } from "@/lib/utils/captureElement";
import { toPdfText } from "@/lib/utils/pdfText";

/** What a PDF really holds for a line of text */
const drawnText = (text: string) => {
  const doc = new jsPDF({ compress: false });
  doc.text(text, 20, 20);
  const content = new TextDecoder("windows-1252").decode(
    doc.output("arraybuffer"),
  );
  return /\((.*)\) Tj/.exec(content)?.[1];
};

describe("toPdfText", () => {
  it("shows that an emoji breaks its whole line without it", () => {
    expect(drawnText("📈 Excellent progress!")).not.toContain("Excellent");
  });

  it.each([
    ["📈 Excellent progress!", "Excellent progress!"],
    ["Réviser l’été 👩🏽‍💻 à 14:05", "Réviser l’été à 14:05"],
    ["Cœur – 20 € © #1 *", "Cœur – 20 € © #1 *"],
    ["Zażółć", "Zazó?c"],
    ["🎯", ""],
  ])("turns %s into readable text", (text, expected) => {
    expect(toPdfText(text)).toBe(expected);
    if (expected) expect(drawnText(toPdfText(text))).toBe(expected);
  });
});

describe("replaceModernColors", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("rewrites the colors that html2canvas cannot read, everywhere", () => {
    document.body.innerHTML = `
      <div id="chart" style="background-color: rgb(1, 2, 3)">
        <p id="text">Avg</p>
      </div>`;
    const modern: Record<string, Record<string, string>> = {
      BODY: { "background-color": "oklch(1 0 0)" },
      DIV: { "border-top-color": "color(srgb 1 0 0 / 0.5)" },
      P: {
        color: "oklch(0.556 0 0)",
        "box-shadow": "oklab(0.5 0.1 0.1 / 0.2) 0px 1px 2px 0px",
      },
    };
    const original = window.getComputedStyle.bind(window);
    vi.spyOn(window, "getComputedStyle").mockImplementation((element) => {
      const style = original(element);
      const read = style.getPropertyValue.bind(style);
      style.getPropertyValue = (name) =>
        modern[element.tagName]?.[name] ?? read(name);
      return style;
    });

    const chart = document.getElementById("chart")!;
    replaceModernColors(chart, () => "rgba(9, 9, 9, 1)");

    const text = document.getElementById("text")!;
    expect(document.body.style.backgroundColor).toBe("rgba(9, 9, 9, 1)");
    expect(chart.style.borderTopColor).toBe("rgba(9, 9, 9, 1)");
    expect(chart.style.backgroundColor).toBe("rgb(1, 2, 3)");
    expect(text.style.color).toBe("rgba(9, 9, 9, 1)");
    expect(text.style.boxShadow).toBe("rgba(9, 9, 9, 1) 0px 1px 2px 0px");
  });
});
