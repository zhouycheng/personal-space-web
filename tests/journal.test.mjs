import assert from "node:assert/strict";
import { test } from "node:test";
import { publishedEntries, writingActivity } from "../src/reference/journal.ts";

function post(pubDate, draft = false) {
  return {
    frontmatter: { title: "日记", pubDate, draft },
    compiledContent: async () => "<p>第一句。第二句。第三句。第四句。</p>",
  };
}

test("only public posts count, with distinct URLs and one day for two posts", async () => {
  const entries = await publishedEntries({
    "20261231-note.md": post("2026-12-31T15:59:00Z"),
    "20270101-early.md": post("2026-12-31T16:00:00Z"),
    "20270101-late.md": post("2027-01-01T15:59:00Z"),
    "draft.md": post("2028-02-29", true),
  });
  assert.deepEqual(entries.map(entry => entry.day), ["2027-01-01", "2027-01-01", "2026-12-31"]);
  assert.equal(new Set(entries.map(entry => entry.href)).size, 3);
  assert.equal(entries[0].excerpt, "<p>第一句。</p><p>第二句。</p><p>第三句。</p>");
  const years = writingActivity(entries);
  assert.deepEqual(years.map(y => [y.year, y.total, y.activeDays]), [[2027, 2, 1], [2026, 1, 1]]);
  assert.deepEqual(years[0].dates[0].entries, entries.slice(0, 2));
});

test("the leap day and the two partial weeks of a 54-column year fit the calendar", async () => {
  const [year] = writingActivity(await publishedEntries({ "20000101-note.md": post("2000-02-29") }));
  assert.equal(year.weeks, 54);
  assert.equal(year.pad, 6);
  assert.equal(year.dates[59].day, "2000-02-29");
  assert.equal(year.dates[59].entries.length, 1);
  assert.equal(year.dates[181].day, "2000-06-30");
  assert.equal(year.dates[182].day, "2000-07-01");
  assert.equal(year.months.length, 12);
  assert.equal(year.months[6].week, 27);
  assert.equal(year.dates.length, 366);
  assert.equal(year.dates.at(-1).day, "2000-12-31");
});
