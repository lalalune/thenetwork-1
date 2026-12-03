import { expect, test } from "vitest";
import { createServer, type ObservatoryServer } from "../../apps/observatory/src/server.ts";
import { dropTestDb, pgAvailable, testDb } from "../../apps/observatory/test/pg.ts";
import { SQL } from "../../packages/core/src/runtime/postgres.ts";

const first = "a11aaaaa-abcd-4bbb-8ccc-111111111111";
const second = "b22bbbbb-abcd-4bbb-8ccc-222222222222";
const missing = "c33ccccc-abcd-4bbb-8ccc-333333333333";

interface BrowserRoute {
  request(): { url(): string };
  abort(): Promise<void>;
  continue(): Promise<void>;
  fetch(): Promise<unknown>;
  fulfill(options: { response: unknown }): Promise<void>;
}

const browserTest = test.skipIf(!pgAvailable || !process.env.PLAYWRIGHT_MODULE);
browserTest.each([
  { earlier: first, status: 200 },
  { earlier: missing, status: 404 },
])("a delayed $status person lookup cannot change the current cross-app page", async ({ earlier, status }) => {
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE!);
  const token = "cross-app-person-fixture-0123456789abcdef";
  const url = await testDb();
  const sql = new SQL(url);
  let server: ObservatoryServer | undefined;
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  let fetched = () => {};
  let release = () => {};
  const delayed = new Promise<void>(resolve => { fetched = resolve; });
  const released = new Promise<void>(resolve => { release = resolve; });
  try {
    await sql`insert into platform.people (id, lowest_age) values (${first}, 27), (${second}, 42)`;
    await sql`insert into network.members (app_id, id, name, home_city, account_status, age, joined_at)
      values ('friends', 'fixture-person-b', 'Fixture Second', 'nyc', 'active', 42, now())`;
    await sql`insert into platform.memberships (app_id, person_id, member_id, state, joined_at)
      values ('friends', ${second}, 'fixture-person-b', 'active', now())`;
    server = await createServer({ port: 0, development: false, platformEnv: "dev", mode: "real",
      tokens: `cross_app_safety@*:${token}`, peopleUrl: url, staffRolesUrl: false,
      real: { url, service: false }, audit: { url },
    });
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    const origin = new URL(server.url).origin;
    const earlierPath = `/api/person/${earlier}`;
    await page.route("**/*", async (route: BrowserRoute) => {
      const request = new URL(route.request().url());
      if (request.origin !== origin) return route.abort();
      if (request.pathname !== earlierPath) return route.continue();
      const response = await route.fetch();
      fetched();
      await released;
      await route.fulfill({ response });
    });

    const showPerson = async (id: string) => {
      const lookup = page.locator('[aria-label="Cross-app lookup"]');
      if (!await lookup.isVisible()) await page.getByRole("button", { name: "Cross-app", exact: true }).click();
      const field = lookup.getByRole("textbox", { name: "Member id or person id" });
      await field.fill(id);
      await field.press("Enter");
    };
    await page.goto(`${origin}/#token=${token}`);
    await showPerson(earlier);
    const response = page.waitForResponse((result: { url(): string }) => new URL(result.url()).pathname === earlierPath);
    await delayed;
    await showPerson(second);
    await page.getByText("Lowest age 42", { exact: false }).waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /^friends/ }).click();
    const reason = page.getByRole("textbox", { name: "Reason to open friends" });
    const open = reason.locator("xpath=ancestor::form[1]").getByRole("button", { name: "Open", exact: true });
    await reason.fill("four");
    expect(await open.isEnabled()).toBe(false);
    await reason.fill("Synthetic staff read");
    await open.click();
    const member = page.getByText("Member fixture-person-b", { exact: false });
    await member.waitFor();
    const audit = await sql`select roles, target_id, app_id, reason from network.staff_audit where action = 'open_person_app'`;
    expect([...audit]).toEqual([{ roles: ["cross_app_safety"], target_id: second, app_id: "friends", reason: "Synthetic staff read" }]);

    release();
    const earlierResponse = await response;
    expect(earlierResponse.status()).toBe(status);
    await earlierResponse.finished();
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    expect(new URL(page.url()).hash).toBe(`#p=${second}`);
    expect(await page.getByText("Lowest age 42", { exact: false }).isVisible()).toBe(true);
    expect(await page.getByText("Lowest age 27", { exact: false }).count()).toBe(0);
    expect(await page.getByText("not found", { exact: true }).count()).toBe(0);
    expect(await member.isVisible()).toBe(true);
  } finally {
    release();
    await browser?.close();
    await server?.stop();
    await sql.close();
    await dropTestDb();
  }
});
