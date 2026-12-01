import { mkdirSync, renameSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { pkceS256 } from "../../packages/mcp/src/util.ts";
import { APPS } from "../../packages/platform/src/apps.ts";
import { Browser, newPhone, pgAvailable, REDIRECT, startStack, VERIFIER, webJoin, type Stack } from "./harness.ts";

const timeoutMs = 120_000;
const playwright = process.env.PLAYWRIGHT_MODULE;

interface BrowserRequest {
  url(): string;
  method(): string;
}

interface BrowserResponse {
  url(): string;
  request(): BrowserRequest;
}

describe.skipIf(!pgAvailable || !playwright)("Peon built browser authentication through Pages and Postgres", () => {
  let stack: Stack;
  let origin: string;
  const evidence = process.env.PEON_BROWSER_EVIDENCE_DIR;

  beforeAll(async () => {
    stack = await startStack();
    origin = stack.sites.peon.origin;
    if (evidence) mkdirSync(evidence, { recursive: true });
  }, timeoutMs);
  afterAll(async () => { await stack?.close(); }, timeoutMs);

  async function openBrowser() {
    const { chromium } = await import(playwright!);
    const browser = await chromium.launch({ headless: true });
    return browser;
  }

  async function openPage(browser: Awaited<ReturnType<typeof openBrowser>>) {
    const viewport = { width: 900, height: 700 };
    const context = await browser.newContext({
      viewport,
      ...(evidence ? { recordVideo: { dir: evidence, size: viewport } } : {}),
    });
    await context.route("**/*", (route: { request(): BrowserRequest; continue(): Promise<void>; abort(): Promise<void> }) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(8_000);
    return {
      context,
      page,
      async close(recording: string) {
        const video = page.video();
        await context.close();
        if (evidence && video) renameSync(await video.path(), join(evidence, `${recording}.webm`));
      },
    };
  }

  const posted = (path: string) => (response: BrowserResponse) =>
    response.request().method() === "POST" && new URL(response.url()).pathname === path;

  test("LT-SITE-07 verifies Peon lane selection and consent and blocks an under-13 profile", async () => {
    const browser = await openBrowser();
    const adultPhone = newPhone();
    const childPhone = newPhone();
    try {
      for (const fixture of [
        { label: "adult", phone: adultPhone, name: "Rae", birthdate: "1996-03-14", screen: "Done", status: 200 },
        { label: "under-13", phone: childPhone, name: "Ari", birthdate: "2014-06-15", screen: "Blocked", status: 400 },
      ]) {
        const { close, page } = await openPage(browser);
        try {
          const initial = await page.goto(`${origin}/join?via=agent#firstName=${fixture.name}`);
          expect(initial?.status()).toBe(200);
          await page.locator('[data-join-step="Phone"]').waitFor();
          expect(page.url()).toBe(`${origin}/join?via=agent`);
          await page.getByLabel("Mobile number").fill(fixture.phone.slice(2));
          const started = page.waitForResponse(posted("/api/auth/otp/start"));
          await page.getByRole("button", { name: "Text me a code" }).click();
          expect((await started).status()).toBe(200);
          await page.locator('[data-join-step="Code"]').waitFor();
          const code = stack.otp.last(fixture.phone);
          if (!code) throw new Error("The local OTP fixture did not issue a code");
          await page.getByLabel("Code").fill(code);
          const verified = page.waitForResponse(posted("/api/auth/otp/verify"));
          await page.getByRole("button", { name: "Continue", exact: true }).click();
          expect((await verified).status()).toBe(200);
          await page.locator('[data-join-step="Profile"]').waitFor();
          expect(await page.getByLabel("First name").inputValue()).toBe(fixture.name);
          expect(await page.getByLabel("Birthday", { exact: true }).inputValue()).toBe("");
          const wording = await page.locator("[data-consent-wording]").getAttribute("data-consent-wording");
          expect(wording).toBe(APPS.peon.consent.text);
          const consentCheckbox = page.locator("[data-consent-checkbox]");
          const friendship = page.locator('[data-lane-checkbox="friendship"]');
          expect(await page.locator('[data-lane-checkbox="business"]').isChecked()).toBe(true);
          expect(await friendship.isChecked()).toBe(false);
          expect(await consentCheckbox.getAttribute("aria-checked")).toBe("false");
          await page.getByLabel("Birthday", { exact: true }).fill(fixture.birthdate);
          if (fixture.screen === "Done") await friendship.check();
          await consentCheckbox.click();
          const submitted = page.waitForResponse(posted("/api/join"));
          await page.getByRole("button", { name: "Join", exact: true }).click();
          const result = await submitted;
          expect(result.status()).toBe(fixture.status);
          const payload = result.request().postDataJSON();
          const domains = fixture.screen === "Done" ? ["business", "friendship"] : ["business"];
          expect(payload).toMatchObject({
            firstName: fixture.name, birthdate: fixture.birthdate, consent: { sms: true, wording },
            domains: expect.arrayContaining(domains),
          });
          expect(payload.domains).toHaveLength(domains.length);
          await page.locator(`[data-join-step="${fixture.screen}"]`).waitFor();
          if (evidence) await page.screenshot({ path: join(evidence, `peon-join-${fixture.label}.png`) });

          const person = await stack.svc.accounts.personFor(fixture.phone);
          const consent = await stack.svc.people.lastConsent(fixture.phone, "peon");
          if (fixture.screen === "Done") {
            expect(await result.json()).toMatchObject({ ok: true, membership: { firstName: fixture.name } });
            if (!person) throw new Error("Adult browser join did not store a Platform person");
            expect(await stack.svc.people.getMembership(person.id, "peon")).toMatchObject({ firstName: fixture.name, state: "active" });
            const saved = await stack.svc.accounts.memberDomains(person.id, fixture.phone);
            expect(saved.enabledDomains).toEqual(["friendship", "business"]);
            expect(consent.app).toMatchObject({ state: "opted_in", wording: APPS.peon.consent.text });
          } else {
            expect(await result.json()).toMatchObject({ ok: false, error: "under_age" });
            expect(person).toBeUndefined();
            expect(consent).toEqual({});
            const floor = await stack.svc.people.ageFloorRecord(stack.svc.accounts.phoneHash(fixture.phone));
            expect(floor).toMatchObject({
              age: 12, readings: { lower: 20131008, upper: 20141008, youngest: 20141008 },
            });
            expect(floor?.firstExact).not.toBe(true);
            expect((await page.request.get(`${origin}/api/me`)).status()).toBe(401);
          }
        } finally { await close(`peon-join-${fixture.label}`); }
      }
    } finally { await browser.close(); }
  }, timeoutMs);

  test("LT-SITE-04 verifies connector wrong code, resend, rate limit and a different number in the browser", async () => {
    const first = newPhone();
    const second = newPhone();
    const joined = await webJoin(stack, "peon", second, { age: 30 });
    expect(joined.res.status).toBe(200);
    stack.clock.advance(31_000);
    const registration = await stack.site("peon", "/oauth/register", {
      json: { client_name: "Local Peon browser fixture", redirect_uris: [REDIRECT], token_endpoint_auth_method: "none" },
    });
    expect(registration.status).toBe(201);
    const { client_id } = await registration.json();
    const query = new URLSearchParams({
      response_type: "code", client_id, redirect_uri: REDIRECT, state: "local-peon-auth-code",
      resource: `${origin}/mcp`, code_challenge: pkceS256(VERIFIER), code_challenge_method: "S256",
    });
    const browser = await openBrowser();
    try {
      const { close, page } = await openPage(browser);
      try {
        const submit = async (path: string, name: string) => {
          const response = page.waitForResponse(posted(path));
          await page.getByRole("button", { name, exact: true }).click();
          return response;
        };
        const phone = page.getByLabel("Your phone number");
        const code = page.getByLabel("Code", { exact: true });
        const codeError = async () => {
          await page.locator('input[name="code"][aria-invalid="true"]').waitFor();
          const description = await code.getAttribute("aria-describedby");
          expect(description).toBe("code-error");
          await page.locator("#code-error").waitFor();
        };
        await page.goto(`${origin}/oauth/authorize?${query}`);
        await phone.fill(first);
        const start = await submit("/oauth/authorize/phone", "Text me a code");
        expect(start.status()).toBe(200);
        await code.fill("000000");
        expect(await page.content()).not.toContain(first);
        const wrong = await submit("/oauth/authorize/code", "Continue");
        expect(wrong.status()).toBe(400);
        await codeError();
        if (evidence) await page.screenshot({ path: join(evidence, "peon-oauth-wrong-code.png") });

        stack.clock.advance(31_000);
        const sentBefore = stack.otp.sent.length;
        expect((await submit("/oauth/authorize/resend", "Resend code")).status()).toBe(200);
        await page.getByRole("status").waitFor();
        expect(stack.otp.sent.slice(sentBefore).map(row => row.e164)).toEqual([first]);
        expect((await submit("/oauth/authorize/resend", "Resend code")).status()).toBe(429);
        await codeError();
        expect(stack.otp.sent).toHaveLength(sentBefore + 1);
        expect(await page.content()).not.toContain(first);
        if (evidence) await page.screenshot({ path: join(evidence, "peon-oauth-rate-limit.png") });

        expect((await submit("/oauth/authorize/change-phone", "Use a different number")).status()).toBe(200);
        expect(await phone.inputValue()).toBe("");
        await phone.fill(second);
        expect((await submit("/oauth/authorize/phone", "Text me a code")).status()).toBe(200);
        const secondCode = stack.otp.last(second);
        if (!secondCode) throw new Error("The local OTP fixture did not issue a code for the second phone");
        await code.fill(secondCode);
        expect(await page.content()).not.toContain(second);
        expect((await submit("/oauth/authorize/code", "Continue")).status()).toBe(200);
        await page.getByRole("heading", { name: "Allow this assistant?" }).waitFor();
        if (evidence) await page.screenshot({ path: join(evidence, "peon-oauth-second-number.png") });
      } finally { await close("peon-oauth-code"); }
    } finally { await browser.close(); }
  }, timeoutMs);

  test("LT-SITE-08 reauthenticates, refuses an occupied number, and changes and restores the phone in Chromium", async () => {
    const [current, replacement, occupied] = [newPhone(), newPhone(), newPhone()];
    const joined = await webJoin(stack, "peon", current, { age: 30, firstName: "Rae" });
    expect(joined.res.status).toBe(200);
    expect((await webJoin(stack, "peon", occupied, { age: 29, firstName: "Maya" })).res.status).toBe(200);
    const person = await stack.svc.accounts.personFor(current);
    const other = await stack.svc.accounts.personFor(occupied);
    if (!person || !other) throw new Error("The local accounts were not enrolled");
    stack.clock.advance(11 * 60_000);

    const browser = await openBrowser();
    try {
      const { context, close, page } = await openPage(browser);
      try {
        await context.addCookies([...joined.b.jar].map(([name, value]) => ({ name, value, url: origin, httpOnly: true })));
        const opened = await page.goto(`${origin}/phone`);
        expect(opened?.status()).toBe(200);
        const newNumber = page.getByLabel("New mobile number");
        const step = (name: string) => page.locator(`[data-phone-step="${name}"]`);
        const submit = async (path: string, name: string) => {
          const response = page.waitForResponse(posted(path));
          await page.getByRole("button", { name, exact: true }).click();
          return response;
        };
        const start = async (phone: string) => {
          await newNumber.fill(phone.slice(2));
          return submit("/api/me/phone/start", "Send code");
        };
        const confirm = async (phone: string) => {
          const code = stack.otp.last(phone);
          if (!code) throw new Error("The synthetic change code was not issued");
          await page.getByLabel("Code").fill(code);
          return submit("/api/me/phone/confirm", "Change number");
        };
        const session = async () => {
          const currentSession = new Browser();
          for (const { name, value } of await context.cookies(origin)) currentSession.jar.set(name, value);
          if (!currentSession.jar.get("sid_peon")) throw new Error("Peon did not set a browser session");
          return currentSession;
        };

        await step("PhoneNewNumber").waitFor();
        const stale = await start(replacement);
        expect(stale.status()).toBe(403);
        expect(await stale.json()).toMatchObject({ error: "reauth" });
        await step("PhoneSignIn").getByRole("alert").waitFor();
        expect(stack.otp.last(replacement)).toBeUndefined();
        if (evidence) await page.screenshot({ path: join(evidence, "peon-phone-reauth.png") });
        await page.getByLabel("Mobile number", { exact: true }).fill(current.slice(2));
        expect((await submit("/api/auth/otp/start", "Text me a code")).status()).toBe(200);
        const oldCode = stack.otp.last(current);
        if (!oldCode) throw new Error("The synthetic sign-in code was not issued");
        await page.getByLabel("Code").fill(oldCode);
        expect((await submit("/api/auth/otp/verify", "Continue")).status()).toBe(200);
        await step("PhoneNewNumber").waitFor();
        const beforeMove = await session();

        const countBefore = stack.otp.sent.length;
        const same = await start(current);
        expect(same.status()).toBe(400);
        expect(await same.json()).toMatchObject({ error: "same_number" });
        await step("PhoneNewNumber").getByRole("alert").waitFor();
        expect(stack.otp.sent).toHaveLength(countBefore);

        expect((await start(occupied)).status()).toBe(200);
        const conflict = await confirm(occupied);
        expect(conflict.status()).toBe(409);
        expect(await conflict.json()).toMatchObject({ error: "number_in_use" });
        await step("PhoneNewNumber").getByRole("alert").waitFor();
        if (evidence) await page.screenshot({ path: join(evidence, "peon-phone-in-use.png") });
        expect(await stack.svc.accounts.personFor(occupied)).toMatchObject({ id: other.id });
        expect(await stack.svc.accounts.personFor(current)).toMatchObject({ id: person.id });

        expect((await start(replacement)).status()).toBe(200);
        expect((await confirm(replacement)).status()).toBe(200);
        await step("PhoneDone").waitFor();
        const afterMove = await session();
        expect(afterMove.jar.get("sid_peon") === beforeMove.jar.get("sid_peon")).toBe(false);
        expect((await stack.site("peon", "/api/me", { browser: beforeMove })).status).toBe(401);
        const moved = await page.request.get(`${origin}/api/me`);
        expect(moved.status()).toBe(200);
        expect(await moved.json()).toMatchObject({ membership: { firstName: "Rae" } });
        expect(await stack.svc.accounts.personFor(replacement)).toMatchObject({ id: person.id });
        expect(await stack.svc.accounts.personFor(current)).toBeUndefined();
        if (evidence) await page.screenshot({ path: join(evidence, "peon-phone-changed.png") });

        stack.clock.advance(31_000);
        await page.reload();
        await step("PhoneNewNumber").waitFor();
        expect((await start(current)).status()).toBe(200);
        expect((await confirm(current)).status()).toBe(200);
        await step("PhoneDone").waitFor();
        expect((await stack.site("peon", "/api/me", { browser: afterMove })).status).toBe(401);
        expect((await page.request.get(`${origin}/api/me`)).status()).toBe(200);
        expect(await stack.svc.accounts.personFor(current)).toMatchObject({ id: person.id });
        expect(await stack.svc.accounts.personFor(replacement)).toBeUndefined();
        expect(stack.otp.sent.slice(countBefore).map(({ e164, app }) => [e164, app])).toEqual([
          [occupied, "peon"], [replacement, "peon"], [current, "peon"],
        ]);
      } finally { await close("peon-phone-change"); }
    } finally { await browser.close(); }
  }, timeoutMs);
});
