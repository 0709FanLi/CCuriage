import { test, expect } from "@playwright/test";

test("unauth history click prompts login, then redirects after login", async ({
  page,
  request,
}) => {
  const email = `e2e_hist_${Date.now()}@example.com`;
  const password = "Abc123!@#";

  // Create user via API (register requires email code)
  const sendResp = await request.post("http://localhost:8006/auth/email/code", {
    data: { email, purpose: "register" },
  });
  expect(sendResp.ok()).toBeTruthy();

  const debugUrls = [
    `http://localhost:8006/auth/email/code/debug?email=${encodeURIComponent(email)}&purpose=register`,
    `http://localhost:8006/api/auth/email/code/debug?email=${encodeURIComponent(email)}&purpose=register`,
  ];

  let code: string | null = null;
  for (let i = 0; i < 20 && !code; i += 1) {
    for (const url of debugUrls) {
      const resp = await request.get(url);
      if (!resp.ok()) continue;
      const data = (await resp.json()) as { code?: string };
      if (typeof data.code === "string" && data.code.trim()) {
        code = data.code.trim();
        break;
      }
    }
    if (!code) await page.waitForTimeout(250);
  }
  expect(code).toBeTruthy();

  const regResp = await request.post("http://localhost:8006/auth/register", {
    data: {
      email,
      email_code: code!,
      purpose: "register",
      password,
      confirm_password: password,
    },
  });
  expect(regResp.ok()).toBeTruthy();

  // Ensure logged out in browser
  await page.addInitScript(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  await page.goto("http://localhost:3005/");

  // Click history (unauth)
  await page.getByTestId("history-button").click();
  await page.getByTestId("login-required-dialog").waitFor();
  await page.getByTestId("login-required-go-login").click();

  // Login dialog opens
  await page.getByText("欢迎回来").waitFor({ timeout: 10_000 });
  await page.getByTestId("auth-email").fill(email);
  await page.getByTestId("auth-password").fill(password);
  await page.getByTestId("auth-submit").click();

  // Should redirect to /history after successful login
  await page.waitForURL("**/history", { timeout: 15_000 });
  await expect(page.getByText("创作历史")).toBeVisible();
});

