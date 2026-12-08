// Measures SumUp sales-import payloads against a LOCAL backend only.
// Usage: node tests/kitchen-purchasing/payload-probe.mjs <rows> [base] [token]
import { generateSumUpCSV } from "./sumup-fixture.mjs";
const rows = Number(process.argv[2] ?? 4033);
const base = process.argv[3] ?? "http://127.0.0.1:8093";
const token = process.argv[4] ?? "dev-manager-token";
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(base))
  throw new Error("payload probe only runs against a local backend");
const LIMIT = 4.5 * 1024 * 1024; // Vercel Functions request/response body cap
const auth = { Authorization: `Bearer ${token}` };
const report = [];
function record(step, direction, bytes, status) {
  report.push({ step, direction, status, bytes, MiB: +(bytes / 1048576).toFixed(2), overVercel45: bytes > LIMIT });
}
const csv = generateSumUpCSV(rows, { seed: rows + Number(process.env.SEED ?? 0) });
const upload = await fetch(`${base}/admin/kitchen-sales-imports`, {
  method: "POST",
  headers: { ...auth, "Content-Type": "text/csv" },
  body: csv,
});
const uploadText = await upload.text();
record("POST upload", "request", Buffer.byteLength(csv), upload.status);
record("POST upload", "response", Buffer.byteLength(uploadText), upload.status);
if (!upload.ok) {
  console.log(uploadText.slice(0, 400));
  console.table(report);
  process.exit(1);
}
const created = JSON.parse(uploadText);
const get = async (label) => {
  const r = await fetch(`${base}/admin/kitchen-sales-imports/${created.id}`, { headers: auth });
  const t = await r.text();
  record(label, "response", Buffer.byteLength(t), r.status);
  return JSON.parse(t);
};
const list = await fetch(`${base}/admin/kitchen-sales-imports`, { headers: auth });
record("GET list", "response", Buffer.byteLength(await list.text()), list.status);
const detail = await get("GET detail (unreviewed)");
// Full review: map every group; give every included sale a fee and every
// Menú Ejecutivo sale four choices — the heaviest legitimate evidence payload.
const mappings = detail.products.map((p) =>
  p.name === "Menú Ejecutivo"
    ? { product_key: p.key, scope: "executive" }
    : p.category === "Pastelería" && p.name === "Brownie"
      ? { product_key: p.key, scope: "exclude" }
      : { product_key: p.key, scope: "menu_item", menu_item_id: "americano" },
);
const scopeOf = Object.fromEntries(mappings.map((m) => [m.product_key, m.scope]));
const evidence = [];
for (const line of detail.lines) {
  if (line.kind === "tip" || scopeOf[line.product_key] === "exclude") continue;
  const e = { line_id: line.id, variable_fees_clp: Math.round(line.net_clp * 0.0175) };
  if (line.kind === "sale" && scopeOf[line.product_key] === "executive")
    e.executive_choices = [
      { course: "entrada", option: "crema-de-zapallo" },
      { course: "fondo", option: "pollo-al-limon-con-quinoa" },
      { course: "bebida", option: "limonada-de-menta" },
      { course: "queque", option: "queque-de-naranja" },
    ];
  if (line.kind === "refund") {
    e.refund_disposition = "unknown";
    e.variable_fees_clp = Math.round(Math.abs(line.net_clp) * 0.0175) * -1;
  }
  evidence.push(e);
}
const body = JSON.stringify({ expected_revision: detail.revision, mappings, evidence });
const put = await fetch(`${base}/admin/kitchen-sales-imports/${created.id}/review`, {
  method: "PUT",
  headers: { ...auth, "Content-Type": "application/json" },
  body,
});
const putText = await put.text();
record("PUT review (all mappings + fees + ME choices)", "request", Buffer.byteLength(body), put.status);
record("PUT review", "response", Buffer.byteLength(putText), put.status);
if (!put.ok) console.log(putText.slice(0, 400));
await get("GET detail (reviewed)");
console.log(JSON.stringify({ rows, csvRows: csv.split("\n").length - 2, products: detail.products.length, lines: detail.lines.length }));
console.table(report);
