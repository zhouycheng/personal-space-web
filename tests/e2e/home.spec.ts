import { expect, test } from "@playwright/test";
import { once } from "node:events";
import { createServer } from "node:http";
import { presenceAPI } from "../../scripts/presence.mjs";

test("the bird waits between gestures, varies its perches and returns the period", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T00:01:00Z"));
  await page.addInitScript(() => { Math.random = () => 0; });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const title = page.locator("#a-lead");
  await title.evaluate(() => document.fonts.ready.then(() => undefined));
  const active = () => title.evaluate(el => el.getAnimations({ subtree: true }).length);
  const trigger = async (roll: number, wait = 28_000) => {
    await page.evaluate(n => { Math.random = () => n; }, roll);
    await page.clock.fastForward(wait);
  };
  const finish = async () => {
    await title.evaluate(el => el.getAnimations({ subtree: true }).forEach(a => a.finish()));
    await expect.poll(active).toBe(0);
  };
  const feet = () => title.evaluate(el => {
    const point = (selector: string, y: number) => new DOMPoint(0, y).matrixTransform(
      el.querySelector<SVGGraphicsElement>(selector)!.getScreenCTM()!,
    ).x;
    const toe = point(".bird-front-foot", 24);
    const units = 100 / parseFloat(getComputedStyle(el).fontSize);
    const left = (selector: string) => el.querySelector(selector)!.getBoundingClientRect().left;
    return {
      h: (toe - left(".bird-origin")) * units, r: (toe - left(".hello-name")) * units,
      left: left(".bird-body"),
      lean: (toe - point(".bird-body", 0)) * units,
      spread: Math.abs(toe - point(".bird-back-foot", 24)) * units,
    };
  });
  const initial = await feet();
  expect(initial.left).toBeGreaterThanOrEqual(0);
  expect(Math.min(Math.abs(initial.h - 14.7), Math.abs(initial.h - 59.4))).toBeLessThan(3);
  await trigger(0.7, 11_999);
  expect(await active()).toBe(0);
  await page.clock.fastForward(1);
  await title.evaluate(el => {
    for (const a of el.getAnimations({ subtree: true })) {
      a.pause();
      a.currentTime = Number(a.effect!.getTiming().duration) / 2;
    }
  });
  expect((await feet()).spread).toBeGreaterThan(25);
  await finish();
  const firstR = await feet();
  expect(firstR.r).toBeGreaterThan(28);
  expect(firstR.r).toBeLessThanOrEqual(37);
  expect(firstR.lean).toBeCloseTo(0, 1);
  expect(firstR.spread).toBeCloseTo(0, 1);

  await trigger(0.95, 12_001);
  expect(await active()).toBe(0);
  await page.clock.fastForward(12_000);
  await finish();
  const secondR = await feet();
  expect(secondR.r).toBeGreaterThanOrEqual(15);
  expect(firstR.r - secondR.r).toBeGreaterThan(8);
  await expect(title.locator(".full-stop")).toHaveCSS("opacity", "0");
  await expect(title.locator(".bird-dot")).toHaveCSS("opacity", "1");
  await trigger(0.4);
  await finish();
  expect(Math.abs((await feet()).h - 59.4)).toBeLessThan(3);
  await expect(title.locator(".full-stop")).toHaveCSS("opacity", "1");
  await expect(title.locator(".bird-dot")).toHaveCSS("opacity", "0");

  for (const [roll, selector] of [[0.1, ".bird-eye"], [0.4, ".bird-profile"]] as const) {
    await trigger(roll);
    expect(await title.locator(selector).evaluate(el => el.getAnimations().length)).toBe(1);
    await finish();
  }
});

test("the dance illustration changes steps and the copy follows the active preview", async ({ page, isMobile }) => {
  await page.goto("/?theme=light#dance");
  const dancer = page.getByRole("button", { name: "Change dance step" });
  const log = page.getByRole("button", { name: "Dance log" });
  const journal = page.getByRole("link", { name: "Journal" });
  const copy = page.locator("#dance-title, .dance-copy p");
  const danceCopy = ["I’m learning to dance.", "I want to remember my first steps."];
  const journalCopy = ["I’m keeping a journal.", "It helps me find my own rhythm."];
  await expect(copy).toHaveText(danceCopy);
  await expect(dancer.locator(".hop")).toHaveCSS("fill", "none");
  await expect(dancer.locator(".dancing")).toBeVisible();
  await dancer.click();
  await expect(dancer).toHaveAttribute("aria-pressed", "true");
  const [logTop, journalTop] = await page.locator(".dance-copy .btn").evaluateAll(
    buttons => buttons.map(button => button.getBoundingClientRect().top),
  );
  expect(logTop).toBe(journalTop);
  if (!isMobile) {
    await journal.hover();
    await page.locator("#dance-title").hover();
    await expect(copy).toHaveText(journalCopy);
    await expect(dancer.locator(".seated")).toHaveCSS("opacity", "1");
    await expect(dancer.locator(".dancing")).toBeHidden();
    await expect(dancer.locator(".resting")).toBeVisible();
    await log.hover();
    await page.locator("#dance-title").hover();
    await expect(copy).toHaveText(danceCopy);
    await expect(dancer.locator(".dancing")).toHaveCSS("opacity", "1");
    await expect(dancer.locator(".seated")).toBeHidden();
    await expect(dancer).toHaveAttribute("aria-pressed", "true");
    await log.focus();
    await page.keyboard.press("Tab");
    await expect(copy).toHaveText(journalCopy);
    await expect(dancer.locator(".seated")).toBeVisible();
    await page.keyboard.press("Shift+Tab");
    await expect(copy).toHaveText(danceCopy);
  }
  await expect(journal).toHaveJSProperty("href", new URL("/journal/?theme=light", page.url()).href);
  await expect(journal.locator("[aria-hidden]")).toHaveText("↗");
  await log.click();
  await expect(page.getByRole("dialog", { name: "Dance log" })).toContainText("I went dancing for the first time today.");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(copy).toHaveText(danceCopy);
  await expect(dancer.locator(".skipping")).toBeVisible();
});

test("the project list shows repository creation dates only on the full page", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference", colorScheme: "dark" });
  await page.goto("/?theme=light");
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const position = await page.locator("#things").evaluate(section => {
    window.scrollTo({ top: section.offsetTop - 48, behavior: "instant" });
    return window.scrollY;
  });
  await expect(page.locator("#a-rows .r-name")).toHaveText(["PhrasePerch", "FrameLean", "QnadAS"]);
  expect(await page.locator("#a-rows .r-desc").first().evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return range.getClientRects().length;
  })).toBe(1);
  await expect(page.locator("#a-rows time")).toHaveCount(0);
  await page.getByRole("link", { name: /See them all/ }).click();
  await expect(page).toHaveURL(/\/projects\/\?theme=light$/);
  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
  await expect(page.locator("time")).toHaveText(["2026-10-03", "2026-08-31", "2026-05-27", "2026-05-06"]);
  await expect(page.getByRole("link", { name: "QnadAS" })).toHaveAttribute("href", "https://github.com/zhouycheng/QandAS");
  await expect(page.locator("table tbody a")).toHaveCount(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width);
  await page.getByRole("link", { name: /Home/i }).click();
  await expect(page).toHaveURL(/\/\?theme=light$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(position);
  await expect(page.locator("#things-title")).toBeInViewport();
  await page.goto("/projects/?theme=light");
  await page.getByRole("link", { name: /Home/i }).click();
  await expect(page).toHaveURL(/\/\?theme=light#things$/);
  await expect(page.locator("#things-title")).toBeInViewport();
  await expect(page.locator("html")).toHaveCSS("scroll-behavior", "auto");
});

test("the contact bubble streams app names while it is visible", async ({ page, request }) => {
  const api = presenceAPI({ getToken: () => "test-write-key" });
  let readers = 0;
  const server = createServer((req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    if (req.method === "GET") {
      readers++;
      res.once("close", () => readers--);
    }
    void api(req, res, () => res.writeHead(404).end());
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw Error("Presence test could not bind TCP");
  const endpoint = `http://127.0.0.1:${address.port}/api/presence`;
  const report = async (app: string | null) => {
    const response = await request.put(endpoint, {
      headers: { Authorization: "Bearer test-write-key" }, data: { app },
    });
    expect(response.status()).toBe(204);
  };

  try {
    await page.addInitScript(url => {
      const BrowserEventSource = window.EventSource;
      window.EventSource = class extends BrowserEventSource {
        constructor(path: string, init?: EventSourceInit) {
          super(path === "/api/presence" ? url : path, init);
        }
      };
    }, endpoint);
    await report("Figma");
    await page.goto("/");
    const chat = page.locator("#a-me");
    const status = chat.getByRole("status");
    expect(readers).toBe(0);
    await chat.scrollIntoViewIfNeeded();
    await expect(status).toHaveText("I’m using Figma.");
    await expect(chat.locator("img")).toHaveCSS("border-top-width", "0px");
    await report("Unlisted editor");
    await expect(status).toHaveText("I’m using Unlisted editor.");
    const longName = "W".repeat(100);
    await report(longName);
    await expect(status).toHaveText(`I’m using ${longName}.`);
    expect(await status.evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(
      await status.evaluate(el => el.clientWidth) + 1,
    );
    await report(null);
    await expect(status).toBeEmpty();
    await expect(chat.getByRole("heading")).toHaveText("Say hi!");

    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(chat).not.toBeInViewport();
    await expect.poll(() => readers).toBe(0);
    await report("Xcode");
    await chat.scrollIntoViewIfNeeded();
    await expect(status).toHaveText("I’m using Xcode.");
  } finally {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});

test("the portrait pen travels between strokes without jumping", async ({ page }) => {
  await page.goto("/?theme=light");
  const tip = page.locator("#tip");
  await expect(tip).toHaveClass(/on/);
  await expect(tip.locator("span")).toHaveCSS("mask-image", /quill\.webp/);
  const motion = await tip.evaluate(async (el) => {
    const position = () => new DOMMatrix(getComputedStyle(el).transform);
    const start = performance.now();
    let prev = position(), lastMove = start, largestStep = 0;
    while (performance.now() - lastMove < 300) {
      await new Promise(requestAnimationFrame);
      const next = position();
      const step = Math.hypot(next.e - prev.e, next.f - prev.f);
      if (step > 0) lastMove = performance.now();
      largestStep = Math.max(largestStep, step);
      prev = next;
    }
    return { duration: lastMove - start, largestStep };
  });
  expect(motion.duration).toBeGreaterThan(4500);
  expect(motion.largestStep).toBeLessThan(48);
  await expect(tip).not.toHaveClass(/on/);
});

test("the shuttle can be hit in flight or from its landing spot", async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/?theme=light#photos");
  const button = page.getByRole("button", { name: "Bounce the shuttlecock" });
  const art = button.locator("span");
  await button.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  const center = () => art.evaluate(el => {
    const box = el.getBoundingClientRect();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  });
  const hit = ({ x, y }: { x: number, y: number }) =>
    isMobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
  const sample = () => art.evaluate(el => {
    const [flight] = el.getAnimations();
    flight.pause();
    const height = () => -new DOMMatrixReadOnly(getComputedStyle(el).transform).f;
    flight.currentTime = 0;
    const start = height();
    flight.currentTime = Number(flight.effect!.getTiming().duration) * 0.35;
    return { start, airborne: height() };
  });

  const origin = await center();
  await hit(origin);
  const { peaks, impacts } = await art.evaluate(el => {
    const [flight] = el.getAnimations();
    flight.pause();
    const duration = Number(flight.effect!.getTiming().duration);
    const heights = Array.from({ length: 121 }, (_, index) => {
      flight.currentTime = duration * index / 120;
      return -new DOMMatrixReadOnly(getComputedStyle(el).transform).f;
    });
    flight.currentTime = 0;
    return {
      peaks: heights.filter((height, i) => height > 1 && height >= heights[i - 1] && height > heights[i + 1]),
      impacts: heights.filter((height, i) => height < heights[i - 1] && height <= heights[i + 1]),
    };
  });
  expect(peaks).toHaveLength(3);
  expect(peaks[1]).toBeGreaterThan(10);
  expect(peaks[1]).toBeLessThan(peaks[0] / 3);
  expect(peaks[2]).toBeLessThan(peaks[1] / 2);
  expect(impacts).toHaveLength(2);
  expect(Math.max(...impacts)).toBeLessThan(5);
  const first = await sample();
  expect(first.airborne).toBeGreaterThan(50);
  await hit(await center());
  const second = await sample();
  expect(second.start).toBeCloseTo(first.airborne, 0);
  expect(second.airborne).toBeGreaterThan(first.airborne);
  await hit(origin);
  expect((await sample()).start).toBeCloseTo(second.airborne, 0);
  await expect(art).toHaveCSS("mask-image", /shuttlecock\.webp/);
  await art.evaluate(el => el.getAnimations()[0].finish());
  await expect(art).toHaveCSS("transform", "none");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await button.press("Space");
  expect((await sample()).airborne).toBeGreaterThan(50);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(art).toHaveCSS("transform", "none");
  await button.press("Enter");
  await expect(art).toHaveCSS("transform", "none");
});

test("the reference home draws on scroll and opens local prints", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/?theme=light");
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(255, 246, 234)",
  );
  await expect(page.locator("h1")).toHaveText("Hi, I'm Rayce.");
  await expect(page.locator("h1")).toHaveCSS("color", "rgb(0, 51, 230)");
  await expect(page.locator("html")).toHaveAttribute("data-line", "");
  await expect(page.locator("#tip")).toHaveClass(/on/);
  const layer = (selector: string) => page.locator(selector).evaluate(el => Number(getComputedStyle(el).zIndex));
  expect(await layer("#a-pile")).toBeGreaterThan(await layer("#tip"));
  const strokes = page.locator("#line path");
  const hidden = () =>
    strokes.evaluateAll(
      (paths) =>
        paths.filter(
          (path) => (path as SVGPathElement).style.visibility === "hidden",
        ).length,
    );
  const initial = await hidden();
  expect(initial).toBeGreaterThan(0);
  await page.evaluate(() =>
    window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }),
  );
  await expect.poll(hidden).toBe(0);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await expect.poll(hidden).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    page.viewportSize()!.width,
  );
  const photos = page.locator(".print");
  await expect(photos).toHaveCount(7);
  await photos.first().focus();
  await photos.first().press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator("#closer-caption")).toHaveText("Under the canopy");
  const full = await photos
    .first()
    .evaluate((el: HTMLAnchorElement) => el.href);
  expect(new URL(full).origin).toBe(new URL(page.url()).origin);
  await expect(page.locator("#closer-img")).toHaveJSProperty("src", full);
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#closer-caption")).toHaveText("At the competition desk");
  await page.keyboard.press("Escape");
  await expect(page.locator("#closer")).toBeHidden();
  await expect(photos.nth(1)).toBeFocused();
  expect(errors).toEqual([]);
});

test("reduced motion displays the completed drawing", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
  await page.goto("/");
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(24, 27, 35)",
  );
  await expect(page.locator("html")).toHaveAttribute("data-line", "");
  await expect(page.locator("#tip")).not.toHaveClass(/on/);
  await expect.poll(() => page.locator("#a-ground").evaluate((ground: SVGPathElement) => {
    const line = document.querySelector<SVGSVGElement>("#line")!;
    const paths = Array.from(line.querySelectorAll("path"));
    const toLine = line.getScreenCTM()!.inverse().multiply(ground.getScreenCTM()!);
    return [0.1, 0.5, 0.9].every(t => {
      const point = ground.getPointAtLength(ground.getTotalLength() * t).matrixTransform(toLine);
      return paths.some(path => path.isPointInStroke(point));
    });
  })).toBe(true);
  await expect(page.locator(".full-stop")).toHaveCSS("opacity", "1");
  expect(await page.locator("#a-lead").evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
});
