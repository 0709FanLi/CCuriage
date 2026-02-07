import { test, expect } from "@playwright/test";

test("register and login with email OTP", async ({ page, request }) => {
  const email = `e2e_${Date.now()}@example.com`;
  const password = "Abc123!@#";

  await page.goto("/");

  // Open auth dialog
  await page.getByTestId("user-avatar-trigger").click({ force: true });
  await page.getByTestId("menu-login-register").click();
  await page.getByRole("button", { name: "立即注册" }).click();

  await page.getByTestId("auth-email").fill(email);
  await page.getByTestId("auth-send-code").click();

  // Fetch code via debug endpoint (dev/test only)
  const debugUrls = [
    `http://localhost:8006/auth/email/code/debug?email=${encodeURIComponent(email)}&purpose=register`,
    `http://localhost:8006/api/auth/email/code/debug?email=${encodeURIComponent(email)}&purpose=register`,
  ];

  let code: string | null = null;
  let lastStatus = 0;
  for (let i = 0; i < 20 && !code; i += 1) {
    for (const url of debugUrls) {
      const resp = await request.get(url);
      lastStatus = resp.status();
      if (!resp.ok()) continue;
      const data = (await resp.json()) as { code?: string };
      if (typeof data.code === "string" && data.code.trim()) {
        code = data.code.trim();
        break;
      }
    }
    if (!code) await page.waitForTimeout(300);
  }

  expect(code, `debug code not available (lastStatus=${lastStatus})`).toBeTruthy();

  await page.getByTestId("auth-email-code").fill(code!);
  await page.getByTestId("auth-password").fill(password);
  await page.getByTestId("auth-confirm-password").fill(password);
  await page.getByTestId("auth-submit").click();

  // After register, should switch to login (no auto-login)
  await page.getByRole("heading", { name: "欢迎回来" }).waitFor({ timeout: 10_000 });
  await expect(page.getByTestId("auth-email")).toHaveValue(email);

  // Login
  await page.getByTestId("auth-password").fill(password);
  await page.getByTestId("auth-submit").click();

  // Verify logged in
  await page.getByTestId("auth-form").waitFor({ state: "detached", timeout: 15_000 });
  await page.getByTestId("user-avatar-trigger").click({ force: true });
  await page.getByText("我的账户").waitFor({ timeout: 10_000 });
  await page.getByTestId("menu-logout").waitFor({ timeout: 10_000 });
});

