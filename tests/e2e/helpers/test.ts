/**
 * The test function for every browser test. Import "test" and "expect" from here, never from
 * @playwright/test.
 *
 * It fails any test in which the page asks another origin for anything, breaks its Content
 * Security Policy, logs an error, or throws. A test does not have to ask for these checks.
 */
import { expect, test as base } from "@playwright/test";

export interface Outside {
  /** Requests to an origin other than the page's own. */
  requests: string[];
  /** Content Security Policy violations, as "directive blocked-uri". */
  violations: string[];
  /** Console errors and uncaught errors. */
  errors: string[];
}

const NETWORK_PROTOCOLS = new Set(["http:", "https:", "ws:", "wss:"]);

export const test = base.extend<{ outside: Outside }>({
  outside: [
    async ({ context, baseURL }, use) => {
      if (baseURL === undefined) throw new Error("The tests need a baseURL.");
      const own = new URL(baseURL).origin;
      const outside: Outside = { requests: [], violations: [], errors: [] };
      const isForeign = (url: URL) => NETWORK_PROTOCOLS.has(url.protocol) && url.origin !== own;

      // Nothing leaves the machine even when a test fails: a request to another origin is stopped here.
      await context.route(isForeign, (route) => route.abort());
      context.on("request", (request) => {
        if (isForeign(new URL(request.url()))) outside.requests.push(request.url());
      });

      await context.exposeBinding("reportPolicyViolation", (_source, text: string) => {
        outside.violations.push(text);
      });
      await context.addInitScript(() => {
        document.addEventListener("securitypolicyviolation", (event) => {
          const report = (globalThis as unknown as { reportPolicyViolation: (text: string) => void }).reportPolicyViolation;
          report(`${event.effectiveDirective} ${event.blockedURI}`);
        });
      });

      context.on("console", (message) => {
        if (message.type() === "error") outside.errors.push(message.text());
      });
      context.on("weberror", (error) => outside.errors.push(String(error.error())));

      await use(outside);

      expect(outside.requests, "requests to another origin").toEqual([]);
      expect(outside.violations, "Content Security Policy violations").toEqual([]);
      expect(outside.errors, "errors in the page").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
