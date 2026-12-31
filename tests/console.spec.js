const { test, expect } = require("@playwright/test");
const base = process.env.WEB_URL || "http://127.0.0.1:5173",
  id = "browser-" + Date.now();
test.describe.configure({ mode: "serial" });
async function sign(page, role, route, width = 1366) {
  await page.setViewportSize({ width, height: 850 });
  await page.goto(base + "/campaigns/" + id + "/" + route);
  await page.locator("select").first().selectOption(role);
  await page
    .locator("[type=password]")
    .fill(process.env[role.toUpperCase() + "_PASSWORD"] || role + "-local");
  await page.getByText("Sign in", { exact: true }).click();
  await expect(page.locator("svg")).toBeVisible();
  await expect(page).toHaveURL(base + "/campaigns/" + id + "/" + route);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(width);
}
test("director commits and locks", async ({ page }) => {
  await sign(page, "director", "planning");
  await page.getByText("Preview optimum", { exact: true }).click();
  await page.getByText("Save plan", { exact: true }).click();
  await page.getByText("Lock saved plan", { exact: true }).click();
  await expect(page.locator(".chip.Live")).toBeVisible();
});
test("mobile draft recovery and report", async ({ page }) => {
  await sign(page, "observer", "observe", 390);
  await page.getByRole("button", { name: "HIT", exact: true }).click();
  await page.getByLabel("Start (ms)").fill("-1490");
  await page.reload();
  await expect(page.getByLabel("Start (ms)")).toHaveValue("-1490");
  await expect(page.getByText(/Draft saved on this device/)).toBeVisible();
  await page.getByLabel("End (ms)").fill("-1491");
  await expect(page.getByRole("button", { name: /Submit HIT/ })).toBeDisabled();
  await page.getByLabel("End (ms)").fill("10");
  await page.reload();
  await expect(page.getByLabel("Start (ms)")).toHaveValue("-1490");
  await expect(page.getByLabel("End (ms)")).toHaveValue("10");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: /Submit HIT/ }).click();
  await expect(page.getByRole("status").first()).toContainText("Accepted v3");
});
test("analyst deep link and return to live", async ({ page }) => {
  await sign(page, "analyst", "reconstruct?version=2");
  await expect(page.locator("aside")).toContainText("Historical version 2");
  await page.getByText("Return to live").click();
  await expect(page.locator(".version")).toHaveText("v3");
  await page.getByLabel("Temporary comparison").selectOption("*");
  await expect(page.getByText("Preview · Inconclusive")).toBeVisible();
});
