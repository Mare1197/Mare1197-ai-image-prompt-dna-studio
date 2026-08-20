import { expect, test, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { join } from "node:path";

const routeCandidates = [
  { path: "/design-lab", source: "design-lab" },
  { path: "/studio", source: "studio" },
  { path: "/banks", source: "banks" },
  { path: "/workflows", source: "workflows" },
  { path: "/results", source: "results" },
  { path: "/prompt-dna", source: "prompt-dna" },
  { path: "/references", source: "references" },
  { path: "/history", source: "history" },
  { path: "/presets", source: "presets" },
  { path: "/results/feedback", source: "results/feedback" },
] as const;

const viewports = [
  { label: "desktop", width: 1440, height: 1000 },
  { label: "mobile", width: 390, height: 844 },
] as const;

function routeExists(source: string) {
  return existsSync(join(process.cwd(), "src", "app", source, "page.tsx"));
}

async function openHealthyRoute(page: Page, path: string) {
  const response = await page.goto(path, { waitUntil: "domcontentloaded" });

  expect(response?.status(), `${path} should return a successful status`).toBeLessThan(
    400,
  );
  await expect(page.locator("main").first()).toBeVisible();
  await expect(
    page.getByText(
      /application error|build error|unhandled runtime error|internal server error/i,
    ),
  ).toHaveCount(0);
}

function parseDurations(value: string) {
  return value.split(",").map((duration) => {
    const normalized = duration.trim();

    if (normalized.endsWith("ms")) {
      return Number.parseFloat(normalized);
    }

    if (normalized.endsWith("s")) {
      return Number.parseFloat(normalized) * 1_000;
    }

    return 0;
  });
}

for (const route of routeCandidates) {
  test.describe(route.path, () => {
    test.skip(
      !routeExists(route.source),
      `Route source src/app/${route.source}/page.tsx is not present yet`,
    );

    for (const viewport of viewports) {
      test(`has no page-level horizontal overflow at ${viewport.label} width`, async ({
        page,
      }) => {
        await page.setViewportSize(viewport);
        await openHealthyRoute(page, route.path);

        const dimensions = await page.evaluate(() => ({
          bodyClientWidth: document.body.clientWidth,
          bodyScrollWidth: document.body.scrollWidth,
          rootClientWidth: document.documentElement.clientWidth,
          rootScrollWidth: document.documentElement.scrollWidth,
        }));

        expect(dimensions.rootScrollWidth).toBeLessThanOrEqual(
          dimensions.rootClientWidth + 1,
        );
        expect(dimensions.bodyScrollWidth).toBeLessThanOrEqual(
          dimensions.bodyClientWidth + 1,
        );
      });
    }

    test("exposes a visible, named keyboard focus target", async ({ page }) => {
      await openHealthyRoute(page, route.path);
      await page.keyboard.press("Tab");

      const focusState = await page.evaluate(() => {
        const active = document.activeElement as HTMLElement | null;
        const style = active ? getComputedStyle(active) : null;

        return {
          name:
            active?.getAttribute("aria-label") ??
            active?.getAttribute("title") ??
            active?.textContent?.trim() ??
            "",
          outlineStyle: style?.outlineStyle ?? "none",
          outlineWidth: style?.outlineWidth ?? "0px",
          tagName: active?.tagName ?? "",
        };
      });

      expect(focusState.tagName).not.toBe("");
      expect(focusState.tagName).not.toBe("BODY");
      expect(focusState.tagName).not.toBe("HTML");
      expect(focusState.name.length).toBeGreaterThan(0);
      expect(focusState.outlineStyle).not.toBe("none");
      expect(Number.parseFloat(focusState.outlineWidth)).toBeGreaterThan(0);
    });

    test("honors the operating-system reduced-motion preference", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await openHealthyRoute(page, route.path);

      const motionState = await page.evaluate(() => {
        const interactiveElements = Array.from(
          document.querySelectorAll<HTMLElement>(
            "a, button, input, textarea, summary, [role='button']",
          ),
        ).filter((element) => element.getClientRects().length > 0);

        const durationValues = interactiveElements.flatMap((element) => {
          const style = getComputedStyle(element);
          return [style.animationDuration, style.transitionDuration];
        });

        return {
          durationValues,
          prefersReducedMotion: matchMedia(
            "(prefers-reduced-motion: reduce)",
          ).matches,
        };
      });

      expect(motionState.prefersReducedMotion).toBe(true);
      expect(motionState.durationValues.length).toBeGreaterThan(0);

      const maximumDuration = Math.max(
        0,
        ...motionState.durationValues.flatMap(parseDurations),
      );
      expect(maximumDuration).toBeLessThanOrEqual(0.01);
    });
  });
}
