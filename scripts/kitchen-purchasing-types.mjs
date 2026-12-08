// Generates the owned kitchen-purchasing contract types from a pinned backend
// OpenAPI document. Only the kitchen purchasing, costing and sales paths and
// the schemas they reference are kept, so the app compiles without the
// backend PR being merged and without pulling the whole API surface.
//
// Usage:
//   node scripts/kitchen-purchasing-types.mjs <openapi.yaml> <backend-sha>
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import yaml from "js-yaml";
import openapiTS, { astToString } from "openapi-typescript";

const [source, sha] = process.argv.slice(2);
if (!source || !/^[0-9a-f]{40}$/.test(sha ?? ""))
  throw new Error("usage: kitchen-purchasing-types.mjs <openapi.yaml> <40-char backend sha>");

const raw = readFileSync(source, "utf8");
const doc = yaml.load(raw);
const PATH = /^\/admin\/kitchen-(invoices|purchasing|ingredients|recipes|reports|sales-imports|costs)(\/|$)/;
const paths = Object.fromEntries(Object.entries(doc.paths).filter(([p]) => PATH.test(p)));

// Keep every schema transitively referenced from the kept paths.
const schemas = doc.components.schemas;
const keep = new Set();
const visit = (node) => {
  if (Array.isArray(node)) return node.forEach(visit);
  if (!node || typeof node !== "object") return;
  for (const [k, v] of Object.entries(node)) {
    if (k === "$ref" && typeof v === "string") {
      const name = v.replace("#/components/schemas/", "");
      if (!keep.has(name)) {
        keep.add(name);
        visit(schemas[name]);
      }
    } else visit(v);
  }
};
visit(paths);
const subset = {
  openapi: doc.openapi,
  info: { title: "Deriva kitchen purchasing (subset)", version: sha.slice(0, 12) },
  paths,
  components: { schemas: Object.fromEntries([...keep].sort().map((n) => [n, schemas[n]])) },
};
const ast = await openapiTS(subset);
const digest = createHash("sha256").update(raw).digest("hex");
const header = `/**
 * GENERATED — do not edit by hand.
 * Kitchen purchasing contract subset of deriva-studio-api docs/openapi.yaml
 * pinned at ${sha} (sha256 ${digest}).
 * Regenerate: node scripts/kitchen-purchasing-types.mjs <openapi.yaml> <sha>
 */
`;
writeFileSync("src/kitchen-purchasing/contract.gen.ts", header + astToString(ast));
console.log(`paths ${Object.keys(paths).length}, schemas ${keep.size}`);
