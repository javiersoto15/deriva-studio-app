import assert from "node:assert/strict";
import test from "node:test";
import { countCSVRecords, preflightSalesCSV, SALES_PILOT_MAX_ROWS } from "../../src/kitchen-purchasing/csv";
import { newOption, optionSlug, recipeOptions } from "../../src/kitchen-purchasing/options";
import { generateSumUpCSV } from "./sumup-fixture.mjs";
import type { Recipe } from "../../src/kitchen-purchasing/types";

test("counts records, not lines: quoted newlines, escaped quotes, CRLF, BOM, trailing newline", () => {
  assert.equal(countCSVRecords("a,b\n1,2\n3,4\n"), 2);
  assert.equal(countCSVRecords("a,b\r\n1,2\r\n3,4"), 2);
  assert.equal(countCSVRecords("﻿a,b\n1,2\n"), 1);
  assert.equal(countCSVRecords('a,b\n"line one\nline two",2\n"x ""quoted""\r\nstill",3\n'), 2);
  assert.equal(countCSVRecords("a,b\n\n1,2\n\n"), 1, "blank lines are not records");
  assert.equal(countCSVRecords("a,b\n"), 0);
  assert.equal(countCSVRecords(""), 0);
});

test("synthetic SumUp export: record count equals generated rows (dates are quoted with commas)", () => {
  const csv = generateSumUpCSV(4033, { seed: 1 });
  assert.equal(countCSVRecords(csv), 4033);
});

test("pilot gate: 9,000 rows and 4 MB, with Spanish recovery copy", () => {
  const ok = preflightSalesCSV("ventas.csv", 1000, generateSumUpCSV(SALES_PILOT_MAX_ROWS, { seed: 3 }));
  assert.equal(ok.ok, true);
  const tooMany = preflightSalesCSV("ventas.csv", 1000, generateSumUpCSV(SALES_PILOT_MAX_ROWS + 1, { seed: 3 }));
  assert.equal(tooMany.ok, false);
  assert.match(!tooMany.ok ? tooMany.message : "", /9\.001 filas.*9\.000; exporta por quincena/);
  const big = preflightSalesCSV("ventas.csv", 4 * 1024 * 1024 + 1, null);
  assert.equal(!big.ok && big.reason, "too_large");
  assert.equal(!preflightSalesCSV("ventas.xlsx", 10, "a").ok && "not_csv", "not_csv");
  const empty = preflightSalesCSV("ventas.csv", 10, "Fecha,Tipo\n");
  assert.equal(!empty.ok && empty.reason, "empty");
});

test("option slug: accents, punctuation, length; empty is rejected", () => {
  assert.equal(optionSlug("Ñoquis al pesto con zapallo"), "noquis-al-pesto-con-zapallo");
  assert.equal(optionSlug("  Crema del Día!! "), "crema-del-dia");
  assert.equal(optionSlug("x".repeat(150)).length, 100);
  const r = newOption("¡¡!!", []);
  assert.equal(r.ok, false);
});

test("exact recipe option IDs win; new labels validate collisions without re-slugging stored IDs", () => {
  const recipes = [
    { id: "r1", version: 1, effective_from: "2026-11-01", yield_portions: "10", lines: [], created_at: "", executive_date: "2026-11-10", course: "fondo", option: "Pollo_Limon_v2" },
    { id: "r2", version: 1, effective_from: "2026-11-01", yield_portions: "10", lines: [], created_at: "", executive_date: "2026-11-11", course: "fondo", option: "otro" },
  ] as Recipe[];
  const opts = recipeOptions(recipes, "2026-11-10", "fondo");
  assert.deepEqual(opts.map((o) => o.id), ["Pollo_Limon_v2"], "stored ID kept verbatim, other dates excluded");
  const existing = [...opts, { id: "crema-de-zapallo", label: "Crema de zapallo", source: "new" as const }];
  const clash = newOption("Crema de zapallo!", existing);
  assert.equal(clash.ok, false, "same slug, different label → collision");
  const same = newOption("crema de zapallo", existing);
  assert.equal(same.ok && same.choice.id, "crema-de-zapallo");
  const fresh = newOption("Lentejas", existing);
  assert.equal(fresh.ok && fresh.choice.id, "lentejas");
});
