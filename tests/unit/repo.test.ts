/**
 * Rules of the repository that a plain text check can hold: pinned actions, the guard on the
 * Pages workflow, the ignored folders, the fonts and their licenses, and the wording rules.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

const root = path.join(import.meta.dirname, "..", "..");
const read = (...parts: string[]) => readFileSync(path.join(root, ...parts), "utf8");
/** Every text was found, and each one comes after the one before it. */
function expectRising(positions: number[]): void {
  expect(positions).toEqual(positions.filter((position) => position >= 0).toSorted((a, b) => a - b));
}

function sha256(file: string): string {
  return createHash("sha256")
    .update(readFileSync(path.join(root, "public", "fonts", file)))
    .digest("hex");
}

/**
 * The only full addresses of other sites that index.html may hold outside its link preview tags.
 * Each is a link that the browser follows only when the person clicks it. The page loads none of them.
 */
const LINKS = [
  // "GitHub" in the header: this repository.
  "https://github.com/brian-a-au/sdr-wrapped",
  // "Post a link on LinkedIn": LinkedIn's post page, with the page's own address and nothing else.
  "https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fbrian-a-au.github.io%2Fsdr-wrapped%2F",
  // "Post a link on X": X's post page, with the page's own address and nothing else.
  "https://x.com/intent/post?url=https%3A%2F%2Fbrian-a-au.github.io%2Fsdr-wrapped%2F",
];

const workflows = readdirSync(path.join(root, ".github", "workflows")).map((file) => ({ file, text: read(".github", "workflows", file) }));

describe("the workflows", () => {
  it("are ci and pages", () => {
    expect(workflows.map(({ file }) => file).toSorted()).toEqual(["ci.yml", "pages.yml"]);
  });

  it("pin every action to a commit SHA, with the version in a comment", () => {
    const uses = workflows.flatMap(({ file, text }) =>
      text
        .split("\n")
        .filter((line) => /^\s*(- )?uses:/.test(line))
        .map((line) => `${file}: ${line.trim()}`),
    );
    expect(uses.length).toBeGreaterThan(5);
    expect(uses.filter((line) => !/uses: [\w.-]+\/[\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/.test(line))).toEqual([]);
  });

  it("run every job of the Pages workflow only when the repository is public", () => {
    const text = read(".github", "workflows", "pages.yml");
    const jobs = text
      .slice(text.indexOf("\njobs:"))
      .split(/\n {2}(?=[\w-]+:\n)/)
      .slice(1);
    expect(jobs.map((job) => job.split(":")[0])).toEqual(["build", "deploy"]);
    for (const job of jobs) expect(job.split("\n")[1]).toBe("    if: ${{ !github.event.repository.private }}");
    expect(text).toContain("actions/deploy-pages@");
  });

  it("run the same checks, in the same order, as the pre-push hook and check:all", () => {
    const order = ["format:check", "check", "lint", "check:unused", "test", "build", "check:size", "test:e2e"];
    const scripts = (JSON.parse(read("package.json")) as { scripts: Record<string, string> }).scripts;
    const inOrder = (text: string, find: (name: string) => string) => order.map((name) => text.indexOf(find(name)));

    expect(scripts["check:all"]).toBe(order.map((name) => (name === "test" ? "npm test" : `npm run ${name}`)).join(" && "));
    expect(read(".githooks", "pre-push")).toContain(`for check in ${order.join(" ")}; do`);
    expectRising(
      inOrder(read(".github", "workflows", "ci.yml"), (name) => (name === "test" ? "run: npm test\n" : `run: npm run ${name}\n`)),
    );
  });
});

/** The part of the browser tests that Playwright runs when CI asks for the one given. */
async function shardFor(value: string | undefined) {
  vi.resetModules();
  vi.stubEnv("E2E_SHARD", value);
  return (await import("../../playwright.config.ts")).default.shard;
}

describe("the check job, which main asks for by name", () => {
  const text = read(".github", "workflows", "ci.yml");
  const jobs = new Map(
    text
      .slice(text.indexOf("\njobs:"))
      .split(/\n {2}(?=[\w-]+:\n)/)
      .slice(1)
      .map((job): [string, string] => [job.split(":")[0] ?? "", job]),
  );

  it("fails unless the static checks and every part of the browser tests went well, also when one was skipped or stopped", () => {
    expect([...jobs.keys()]).toEqual(["static", "e2e", "check", "dependency-review"]);
    const gate = jobs.get("check") ?? "";
    // Without always(), a failed job would skip this one, and GitHub counts a skipped check as passed.
    expect(gate).toContain("\n    if: ${{ always() }}\n    needs: [static, e2e]\n");
    expect(gate).toContain('- run: test "$STATIC" = success && test "$E2E" = success\n');
    expect(gate).toContain("STATIC: ${{ needs.static.result }}\n");
    expect(gate).toContain("E2E: ${{ needs.e2e.result }}\n");
    expect(text).not.toContain("continue-on-error");
  });

  it("runs every part of the browser tests: the parts are 1 to their count", () => {
    const e2e = jobs.get("e2e") ?? "";
    const parts = (/\n {8}shard: \[([\d, ]+)\]\n/.exec(e2e)?.[1] ?? "").split(", ").map(Number);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts).toEqual(parts.map((_, index) => index + 1));
    expect(e2e).toContain("E2E_SHARD: ${{ matrix.shard }}/${{ strategy.job-total }}\n");
    // No part leaves out a step.
    expect(e2e.match(/\bif: .*/g)).toEqual(["if: failure()"]);
  });

  it("has Playwright run the part that E2E_SHARD names, and every test with none", async () => {
    try {
      expect(await shardFor("2/6")).toEqual({ current: 2, total: 6 });
      expect(await shardFor("6/6")).toEqual({ current: 6, total: 6 });
      expect(await shardFor(undefined)).toEqual({ current: 1, total: 1 });
      for (const wrong of ["", "7/6", "0/6", "2"]) await expect(shardFor(wrong), wrong).rejects.toThrow("E2E_SHARD");
    } finally {
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });
});

describe("the repository", () => {
  it("ignores the plan folder and the folders for real snapshots", () => {
    const ignored = read(".gitignore").split("\n");
    for (const line of ["docs/plans/", "real-snapshots/", "snapshots/", "private/", "local-data/", "*.real.json"])
      expect(ignored, line).toContain(line);
  });

  it("has CLAUDE.md import AGENTS.md, which leaves tags and releases to the owner", () => {
    expect(read("CLAUDE.md").trim()).toBe("@AGENTS.md");
    const agents = read("AGENTS.md");
    expect(agents).toContain("## This repository is public");
    expect(agents).toContain("Do not tag it, cut a release, or publish a package unless the owner asks");
  });

  it("says in the README and on the page that it is not affiliated with Adobe", () => {
    const line = "sdr-wrapped is a personal project and is not affiliated with Adobe. Adobe, Adobe Analytics and";
    expect(read("README.md")).toContain(line);
    expect(read("index.html")).toContain(line);
  });

  it("has an Unreleased section in the changelog, and the Apache-2.0 license", () => {
    expect(read("CHANGELOG.md")).toContain("\n## Unreleased\n");
    expect(read("LICENSE")).toContain("Apache License\n                           Version 2.0, January 2004");
    expect((JSON.parse(read("package.json")) as { license: string }).license).toBe("Apache-2.0");
  });

  it("has the going public checklist, with its steps in order", () => {
    const text = read("docs", "RELEASING.md");
    const steps = [
      "gitleaks",
      "no real snapshot, real name or real ID",
      "publish a fresh copy",
      "font license files",
      "Switch the repository to public",
      "GitHub Actions",
      "https://brian-a-au.github.io/sdr-wrapped/",
      "CodeQL and dependency review",
      "Tag v0.1.0",
    ];
    expectRising(steps.map((step) => text.toLowerCase().indexOf(step.toLowerCase())));
  });

  it("has a GitHub release for each tag, after the tag is pushed and before the page is checked", () => {
    const text = read("docs", "RELEASING.md");
    const version = text.slice(text.indexOf("## Cutting a version"));
    const steps = ["push the tag", "gh release create vX.Y.Z --verify-tag --title vX.Y.Z --generate-notes", "Pages workflow"];
    expectRising(steps.map((step) => version.indexOf(step)));
  });

  it("reads a time as a Date only in time.ts and zone.ts, since a text with no Z is read in the computer's own zone", () => {
    const allowed = ["read/time.ts", "read/zone.ts"];
    const files = readdirSync(path.join(root, "src"), { recursive: true, encoding: "utf8" })
      .map((file) => file.split(path.sep).join("/"))
      .filter((file) => file.endsWith(".ts") && !allowed.includes(file));
    expect(files.length).toBeGreaterThan(10);
    for (const file of files) {
      const text = read("src", file);
      // new Date() with no argument, for now, is allowed.
      expect(text, file).not.toMatch(/new Date\(\s*[^\s)]/);
      expect(text, file).not.toContain("Date.parse(");
    }
  });

  it("never sorts by the computer's locale, so every computer puts files, snapshots and grades in one order", () => {
    const files = readdirSync(path.join(root, "src"), { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".ts"));
    expect(files.length).toBeGreaterThan(10);
    for (const file of files) expect(read("src", file), file).not.toContain("localeCompare(");
  });
});

describe("the fonts", () => {
  it("are the two Latin subset files, unchanged, with their license files", () => {
    expect(readdirSync(path.join(root, "public", "fonts")).toSorted()).toEqual([
      "OFL-Inter.txt",
      "OFL-SpaceGrotesk.txt",
      "inter-latin-wght-normal.woff2",
      "space-grotesk-latin-wght-normal.woff2",
    ]);
    expect(sha256("inter-latin-wght-normal.woff2")).toBe("7607354f1c7c3affaa83d5efbc70b35528d5f4a9d2976f5537c21a5ffc9caa90");
    expect(sha256("space-grotesk-latin-wght-normal.woff2")).toBe("0640890476fc1198ab4de571fb658de443c4d85b66466ec09534a8737ab1ce9d");
    expect(read("public", "fonts", "OFL-Inter.txt")).toContain("The Inter Project Authors");
    expect(read("public", "fonts", "OFL-SpaceGrotesk.txt")).toContain("The Space Grotesk Project Authors");
  });

  it("are never asked of another site", () => {
    // The link preview tags need full addresses, and the page never loads them, so they are checked on their own.
    const page = read("index.html")
      .split("\n")
      .filter((line) => !line.trim().startsWith('<meta property="og:'));
    // Each allowed link is taken out only as a whole href, so a longer address that starts with one is still found.
    const sources = LINKS.reduce((text, link) => text.replaceAll(`href="${link}"`, ""), [...page, read("src", "styles.css")].join("\n"));
    // An address with no scheme, e.g., "//x.com", "//localhost" or "//[::1]", is an address to another site too.
    const foreign = /fonts\.googleapis|fonts\.gstatic|@import|https?:\/\/|\/\/[\p{L}\p{N}[%_-]/iu;
    for (const address of ["//x.com", "//localhost", "//127.0.0.1", "//[::1]"]) expect(`url(${address}/a)`).toMatch(foreign);
    expect(sources).not.toMatch(foreign);
  });

  it("point the link preview only at the page's own site, and at an image the build has", () => {
    const page = read("index.html");
    const values = [...page.matchAll(/<meta property="og:[a-z:]+" content="([^"]*)"/g)].map((match) => match[1] ?? "");
    const addresses = values.filter((value) => /^[a-z]+:\/\//i.test(value));
    expect(addresses.length).toBeGreaterThan(1);
    for (const address of addresses) expect(address.startsWith("https://brian-a-au.github.io/sdr-wrapped/")).toBe(true);
    const image = /<meta property="og:image" content="https:\/\/brian-a-au\.github\.io\/sdr-wrapped\/([^"]+)"/.exec(page)?.[1];
    expect(image && existsSync(path.join(root, "public", image))).toBe(true);
    // Outside the preview tags, the only full addresses are the links above, each once.
    const others = page
      .split("\n")
      .filter((line) => !line.trim().startsWith('<meta property="og:'))
      .join("\n")
      .match(/https?:\/\/[^"\s]+/g);
    expect(others).toEqual(LINKS);
  });
});

describe("the words on the page", () => {
  const sources = [
    read("index.html"),
    ...readdirSync(path.join(root, "src"), { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".ts"))
      .map((file) => read("src", file)),
  ].join("\n");

  it("never say successfully or please", () => {
    expect(sources).not.toMatch(/successfully|please/i);
  });

  it("write e.g. with a comma after it", () => {
    const docs = [sources, read("README.md"), read("AGENTS.md"), read("CHANGELOG.md"), read("docs", "RELEASING.md")].join("\n");
    expect(docs.match(/e\.g\.(?!,)/g) ?? []).toEqual([]);
  });
});
