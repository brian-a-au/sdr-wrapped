import { describe, expect, it } from "vitest";
import { labelFor, NAMING_RULES, type NamingFacts, styleOf, versionEnding } from "../../src/cards/naming-rules.ts";

/** A plain implementation that earns no label but the last one. */
const plain: NamingFacts = {
  describedShare: 50,
  taggedShare: 50,
  stylesInUse: 2,
  separatorsInUse: 1,
  topStyleShare: 60,
  versionEndings: 0,
};

describe("styleOf", () => {
  it("tells the four styles apart", () => {
    expect(styleOf("Page Name")).toBe("spaces");
    expect(styleOf("Page name")).toBe("spaces");
    expect(styleOf("page_name")).toBe("snake");
    expect(styleOf("PAGE_NAME")).toBe("snake");
    expect(styleOf("page-name")).toBe("kebab");
    expect(styleOf("PageName")).toBe("pascal");
    expect(styleOf("pageName")).toBe("pascal");
  });

  it("goes by the first separator it looks for: a space, then an underscore, then a hyphen", () => {
    expect(styleOf("Checkout funnel, multi-touch")).toBe("spaces");
    expect(styleOf("page_name-v2")).toBe("snake");
    expect(styleOf("Revenue - Net")).toBe("spaces");
  });

  it("gives no style to one word, which could belong to any", () => {
    for (const name of ["Orders", "revenue", "EVAR12", "", "  "]) expect(styleOf(name), name).toBeNull();
  });
});

describe("versionEnding", () => {
  it("finds a version word at the end of a name, in every style", () => {
    expect(versionEnding("Page Name V2")).toBe("v2");
    expect(versionEnding("page_name_v3")).toBe("v2");
    expect(versionEnding("PageNameV12")).toBe("v2");
    expect(versionEnding("page-name-final")).toBe("final");
    expect(versionEnding("PageNameFinal")).toBe("final");
    expect(versionEnding("Checkout (new)")).toBe("new");
    expect(versionEnding("checkout_OLD")).toBe("old");
    expect(versionEnding("売上 v2")).toBe("v2");
    expect(versionEnding("Größe final")).toBe("final");
  });

  it("does not take part of a word, or a version word in the middle", () => {
    for (const name of [
      "Renewal",
      "Threshold",
      "Signal",
      "Visits from the old mobile app",
      "New visitors",
      "Final step reached",
      "pagev2x",
      "Semifinal",
    ]) {
      expect(versionEnding(name), name).toBeNull();
    }
  });
});

describe("labelFor", () => {
  it("Librarian: 80% or more described and tagged", () => {
    expect(labelFor({ ...plain, describedShare: 80, taggedShare: 80 })).toBe("Librarian");
    expect(labelFor({ ...plain, describedShare: 80, taggedShare: 79.9 })).not.toBe("Librarian");
    expect(labelFor({ ...plain, describedShare: 79.9, taggedShare: 100 })).not.toBe("Librarian");
  });

  it("Purist: one style on 90% or more of the names", () => {
    expect(labelFor({ ...plain, stylesInUse: 1, topStyleShare: 90 })).toBe("Purist");
    expect(labelFor({ ...plain, stylesInUse: 2, topStyleShare: 89.9 })).not.toBe("Purist");
  });

  it("Chaotic Neutral: names mix three or more styles and two or more separators", () => {
    expect(labelFor({ ...plain, stylesInUse: 3, separatorsInUse: 2 })).toBe("Chaotic Neutral");
    expect(labelFor({ ...plain, stylesInUse: 4, separatorsInUse: 3 })).toBe("Chaotic Neutral");
    expect(labelFor({ ...plain, stylesInUse: 2, separatorsInUse: 2 })).not.toBe("Chaotic Neutral");
  });

  it("Version Collector: 10 or more names end in a version word", () => {
    expect(labelFor({ ...plain, versionEndings: 10 })).toBe("Version Collector");
    expect(labelFor({ ...plain, versionEndings: 9 })).not.toBe("Version Collector");
  });

  it("Minimalist: under 20% described", () => {
    expect(labelFor({ ...plain, describedShare: 19.9 })).toBe("Minimalist");
    expect(labelFor({ ...plain, describedShare: 20 })).not.toBe("Minimalist");
  });

  it("Easygoing: none of the others", () => {
    expect(labelFor(plain)).toBe("Easygoing");
  });

  it("takes the first label that fits, in the order of the table", () => {
    const everything: NamingFacts = {
      describedShare: 90,
      taggedShare: 90,
      stylesInUse: 4,
      separatorsInUse: 3,
      topStyleShare: 40,
      versionEndings: 30,
    };
    expect(labelFor(everything)).toBe("Librarian");
    expect(labelFor({ ...everything, taggedShare: 10 })).toBe("Chaotic Neutral");
    expect(labelFor({ ...everything, taggedShare: 10, stylesInUse: 2 })).toBe("Version Collector");
    expect(labelFor({ ...everything, taggedShare: 10, describedShare: 5, stylesInUse: 2, versionEndings: 0 })).toBe("Minimalist");
  });

  it("keeps its thresholds in one table", () => {
    expect(NAMING_RULES).toEqual({
      styleMinNames: 10,
      styleInUseShare: 5,
      librarianShare: 80,
      puristShare: 90,
      chaoticStyles: 3,
      chaoticSeparators: 2,
      versionCollectorNames: 10,
      minimalistShare: 20,
    });
  });
});
