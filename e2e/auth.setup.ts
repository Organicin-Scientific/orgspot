import { test as setup } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";
/** Must match `src/lib/app-onboarding.ts` so saved storage skips launch dialogs in e2e. */
const SESSION_LAUNCH_QUOTE_KEY = "orgspot:launch-quote:v1";
const TUTORIAL_DONE_KEY = "orgspot:tutorial:v1:done";

const authFile = path.join(process.cwd(), "e2e/.auth/user.json");

setup("authenticate", async ({ browser }) => {
  await mkdir(path.dirname(authFile), { recursive: true });
  const base = process.env.PLAYWRIGHT_TEST_BASE_URL ?? "http://localhost:3000";
  const context = await browser.newContext();
  const request = context.request;
  const res = await request.post(`${base}/api/auth/dev-login`, {
    data: { email: "admin@example.com" },
    headers: { Origin: base },
  });
  if (!res.ok()) {
    await context.close();
    throw new Error(`dev-login failed: ${res.status()} ${await res.text()}`);
  }
  const page = await context.newPage();
  await page.goto(base);
  await page.evaluate(
    ([sessionKey, tutorialKey]) => {
      sessionStorage.setItem(sessionKey, JSON.stringify({ shown: true }));
      localStorage.setItem(tutorialKey, "1");
    },
    [SESSION_LAUNCH_QUOTE_KEY, TUTORIAL_DONE_KEY] as const,
  );
  await context.storageState({ path: authFile });
  await context.close();
});