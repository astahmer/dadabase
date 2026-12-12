import { expect } from "@playwright/test";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Given, Then, When } from "./fixtures";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pathsFile = path.join(__dirname, "../../.tmp/paths.json");

const loadPaths = () =>
  JSON.parse(readFileSync(pathsFile, "utf8")) as {
    csvDir: string;
    peopleCsvPath: string;
  };

/** Rewrites the fixture csv (a previous scenario's Save may have mutated it). */
function resetCsvFixture() {
  const { peopleCsvPath } = loadPaths();
  const rows = [];
  for (let i = 1; i <= 10; i++) {
    const active = i === 4 ? "" : i % 2 === 0 ? "true" : "false";
    rows.push([i, `person_${i}`, active, (i * 1.5).toFixed(1)].join(","));
  }
  const content = `id,name,active,score\n${rows.join("\n")}\n`;
  writeFileSync(peopleCsvPath, content);
}

Given("I have a CSV connection named {string}", async ({ page }, connectionName: string) => {
  resetCsvFixture();

  await page.goto(`/connections/${connectionName}`, {
    waitUntil: "domcontentloaded",
    timeout: 30_000,
  });
  await expect(page).toHaveURL(new RegExp(`/connections/${connectionName}`));
  await expect(page.getByPlaceholder("Filter tables...")).toBeVisible({ timeout: 45_000 });
});

Then(
  "I should see the CSV save bar with {int} unsaved changes",
  async ({ page }, count: number) => {
    const bar = page.getByTestId("csv-save-bar");
    await expect(bar).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("csv-unsaved-count")).toHaveText(
      new RegExp(`^${count} unsaved changes?$`),
    );
  },
);

Then(
  "the sticky columns should stay clear of the first data column",
  async ({ page }) => {
    const grid = page.locator("[data-cell-selection-grid]");
    const geometry = await grid.evaluate((el) => {
      const row = el.querySelector("tbody tr");
      if (!row) return null;
      const cells = [...row.querySelectorAll("td")].map((td) => {
        const rect = td.getBoundingClientRect();
        const style = getComputedStyle(td);
        return {
          pinned: style.position === "sticky",
          left: rect.left,
          right: rect.right,
          opacity: Number(style.opacity),
          background: style.backgroundColor,
        };
      });
      const pinned = cells.filter((cell) => cell.pinned);
      const data = cells.filter((cell) => !cell.pinned);
      return {
        pinnedRight: Math.max(...pinned.map((cell) => cell.right)),
        dataLeft: data[0]?.left ?? 0,
        pinnedStyles: pinned.map((cell) => ({
          opacity: cell.opacity,
          background: cell.background,
        })),
      };
    });
    expect(geometry).not.toBeNull();
    if (!geometry) return;

    // At rest the sticky columns sit before the data: the first data column
    // starts at (or after) their right edge instead of sliding underneath them.
    expect(geometry.dataLeft).toBeGreaterThanOrEqual(Math.floor(geometry.pinnedRight));

    // Scrolled, the data does pass under the sticky columns, so those columns
    // must be fully opaque: a translucent sticky cell lets the scrolled values
    // show through as if the sticky columns overlapped them.
    await grid.evaluate((el) => {
      el.scrollLeft = 60;
    });
    const scrolledLeft = await grid.evaluate((el) => {
      const row = el.querySelector("tbody tr");
      const dataCell = [...(row?.querySelectorAll("td") ?? [])].find(
        (td) => getComputedStyle(td).position !== "sticky",
      );
      return { scrollLeft: el.scrollLeft, dataLeft: dataCell?.getBoundingClientRect().left ?? 0 };
    });
    expect(scrolledLeft.scrollLeft).toBeGreaterThan(0);
    expect(scrolledLeft.dataLeft).toBeLessThan(geometry.pinnedRight);

    for (const style of geometry.pinnedStyles) {
      expect(style.opacity).toBe(1);
      expect(style.background).not.toBe("rgba(0, 0, 0, 0)");
    }
  },
);

When("I commit the pending cell edits", async ({ page }) => {
  await page.getByRole("button", { name: "Commit…" }).click();
  const review = page.getByRole("dialog");
  await expect(review).toBeVisible({ timeout: 10_000 });
  await review.getByRole("button", { name: "Save changes" }).click();
  await expect(review).toBeHidden({ timeout: 20_000 });
});

When("I save the CSV table to file", async ({ page }) => {
  await page.getByTestId("csv-save-button").click();
  // Bar disappears once the counter resets after a successful save.
  await expect(page.getByTestId("csv-save-bar")).toBeHidden({ timeout: 20_000 });
});

When("I reload the page", async ({ page }) => {
  await page.reload({ waitUntil: "domcontentloaded", timeout: 30_000 });
});

function readPeopleCsv(): string {
  const { peopleCsvPath } = loadPaths();
  return readFileSync(peopleCsvPath, "utf8");
}

Then("the CSV file on disk should contain {string}", async ({}, fragment: string) => {
  expect(readPeopleCsv()).toContain(fragment);
});

Then("the CSV file on disk should not contain {string}", async ({}, fragment: string) => {
  expect(readPeopleCsv()).not.toContain(fragment);
});

Then(
  "a .bak backup for {string} should exist without {string}",
  async ({}, fileName: string, fragment: string) => {
    const { csvDir } = loadPaths();
    const bakPath = path.join(csvDir, `${fileName}.bak`);
    expect(existsSync(bakPath)).toBe(true);
    expect(readFileSync(bakPath, "utf8")).not.toContain(fragment);

    // No tmp litter left behind by the atomic swap.
    const tmpLeftovers = readdirSync(csvDir).filter((f) => f.includes(".tmp-"));
    expect(tmpLeftovers).toEqual([]);
  },
);
