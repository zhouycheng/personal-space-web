import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const original = readFileSync("src/content/journal/20260527-记录和节奏.md", "utf8")
  .split("---")[2].replaceAll("**", "").replace(/[\r\n]/g, "");

test("Journal follows the home theme and returns to the same reading positions", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "no-preference" });
  await page.goto("/?theme=light");
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const y = () => page.evaluate(() => window.scrollY);
  const origin = await page.locator("#dance").evaluate(el => {
    el.scrollIntoView({ block: "center", behavior: "instant" });
    return window.scrollY;
  });
  await page.locator(".dance-copy a span").click();
  await expect(page).toHaveURL(/\/journal\/\?theme=light$/);
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(255, 246, 234)");
  await expect(page.locator(".stats")).toHaveText("1 post · 1 day in 2026");
  await expect(page.locator(".day")).toHaveCount(365);
  const active = page.locator("a.day");
  await expect(active).toHaveCount(1);
  await expect(active).toHaveAttribute("data-day", "2026-05-27");
  const offset = await active.evaluate(el => {
    const tile = el.getBoundingClientRect();
    const wed = document.querySelectorAll(".weekdays span")[1].getBoundingClientRect();
    return Math.abs(tile.top + tile.height / 2 - wed.top - wed.height / 2);
  });
  expect(offset).toBeLessThan(1);
  const more = page.getByRole("link", { name: /Continue reading/ });
  const href = await more.getAttribute("href");
  await expect(active).toHaveAttribute("href", href!);
  await expect(page.getByRole("link", { name: "记录和节奏", exact: true })).toHaveAttribute("href", href!);
  expect((await page.locator(".prose p").allTextContents()).join("")).toEqual(original.slice(0, 192));
  await more.scrollIntoViewIfNeeded();
  const reading = await y();
  await more.click();
  await expect(page).toHaveURL(href!);
  await expect(page.getByRole("heading", { name: "记录和节奏" })).toBeVisible();
  expect(await y()).toBe(0);
  await expect(page.locator("time")).toHaveAttribute("datetime", "2026-05-27");
  await expect(page.locator(".prose strong")).toHaveText("polebug23");
  await expect(page.locator(".prose p")).toHaveCount(8);
  expect((await page.locator(".prose p").allTextContents()).join("")).toEqual(original);
  await page.getByRole("link", { name: /Journal/i }).click();
  await expect(page).toHaveURL(/\/journal\/\?theme=light$/);
  await expect.poll(y).toBe(reading);
  await expect(page.locator("article .appearing, article .waiting")).toHaveCount(0);
  await page.getByRole("link", { name: /Home/i }).click();
  await expect(page).toHaveURL(/\/\?theme=light$/);
  // WebKit can round the restored position to the adjacent CSS pixel.
  await expect.poll(async () => Math.abs((await y()) - origin)).toBeLessThanOrEqual(1);
  await expect(page.locator("#a-phrase")).toHaveText("I’m keeping a journal.");
  await expect(page.locator(".seated")).toBeVisible();
});

test("the writing calendar opens the published post and direct links work", async ({ page, isMobile }) => {
  await page.clock.setFixedTime(new Date(2026, 0, 1, 22));
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.goto("/journal/");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(24, 27, 35)");
  await expect(page.locator(".months span")).toHaveCount(12);
  await expect(page.locator(".weekdays")).toHaveCount(1);
  const calendar = page.locator(".calendar");
  const start = await calendar.evaluate(el => {
    const x = () => el.querySelector(".weekdays")!.getBoundingClientRect().left;
    const left = x();
    el.scrollLeft = el.scrollWidth;
    return {
      scrolled: el.scrollLeft, shift: x() - left,
      end: el.querySelector(".months span:last-child")!.getBoundingClientRect().right,
      rows: new Set([...el.querySelectorAll(".day")].map(day => day.getBoundingClientRect().top)).size,
    };
  });
  expect(start.rows).toBe(7);
  expect(start.shift).toBe(0);
  expect(start.end).toBeLessThanOrEqual(page.viewportSize()!.width);
  if (isMobile) expect(start.scrolled).toBeGreaterThan(200);
  else expect(start.scrolled).toBe(0);
  const left = await calendar.evaluate(el => {
    el.scrollLeft = 135;
    return el.scrollLeft;
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width);
  await page.locator("a.day").click();
  await expect(page.locator(".prose strong")).toHaveText("polebug23");
  const url = page.url();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Journal" })).toBeVisible();
  await expect.poll(() => calendar.evaluate(el => el.scrollLeft)).toBe(left);
  await page.goto(url);
  await page.reload();
  await expect(page.locator(".prose p")).toHaveCount(8);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width);
  await page.getByRole("link", { name: /Journal/i }).click();
  await expect(page).toHaveURL(/\/journal\/$/);
  await page.getByRole("link", { name: /Home/i }).click();
  await expect(page).toHaveURL(/\/#dance$/);
  await expect(page.locator("#dance-title")).toBeInViewport();
});
