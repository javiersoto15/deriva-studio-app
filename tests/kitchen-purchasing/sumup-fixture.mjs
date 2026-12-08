// Synthetic SumUp "detailed item" export (Spanish, CLP) for local tests and
// payload probes. Every value is invented; no live export is ever read here.
const HEADER =
  "Fecha,Tipo,ID de transacción,Forma de pago,Cantidad,Descripción,Categoría,SKU,Moneda,Precio (Bruto),Precio (Neto),IVA,Cuenta";

// [name, category, sku, gross CLP]
export const SYNTHETIC_PRODUCTS = [
  ["Americano", "Café", "CAF-001", 2900],
  ["Cappuccino", "Café", "CAF-002", 3500],
  ["Cortado", "Café", "CAF-003", 2900],
  ["Latte", "Café", "CAF-004", 3700],
  ["Flat White", "Café", "CAF-005", 3900],
  ["Espresso", "Café", "CAF-006", 2400],
  ["V60", "Café", "CAF-007", 4500],
  ["Mocha", "Café", "CAF-008", 4200],
  ["Mate cocido", "Mate", "MAT-001", 2800],
  ["Té verde", "Té", "TE-001", 2600],
  ["Bowl de pollo y quinoa", "Cocina", "COC-001", 8990],
  ["Ensalada proteica", "Cocina", "COC-002", 8490],
  ["Tostada de palta", "Cocina", "COC-003", 5990],
  ["Sándwich de pavo", "Cocina", "COC-004", 6990],
  ["Croissant", "Pastelería", "PAS-001", 2500],
  ["Pan de masa madre", "Pastelería", "PAS-002", 3200],
  ["Queque de limón", "Pastelería", "PAS-003", 2900],
  ["Brownie", "Pastelería", "PAS-004", 2700],
  ["Menú Ejecutivo", "Menú Ejecutivo", "ME-001", 10990],
  ["Jugo natural", "Bebidas", "BEB-001", 3500],
  ["Agua con gas", "Bebidas", "BEB-002", 1900],
  ["Kombucha", "Bebidas", "BEB-003", 3900],
];

function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n) => String(n).padStart(2, "0");

/** rows: total data rows. ~1% refunds, ~4% tips, rest sales; spread over `days` days of Nov 2026. */
export function generateSumUpCSV(rows, { seed = 7, days = 26, startDay = 2 } = {}) {
  const random = mulberry32(seed);
  const lines = [HEADER];
  for (let i = 0; i < rows; i++) {
    const day = startDay + Math.floor((i / rows) * days);
    const hour = 8 + Math.floor(random() * 12);
    const minute = Math.floor(random() * 60);
    const date = `"${pad(day)}-11-2026, ${pad(hour)}:${pad(minute)}"`;
    const roll = random();
    if (roll < 0.04) {
      const gross = 500 + Math.floor(random() * 10) * 100;
      lines.push(`${date},Venta,tx-${i},Tarjeta,1,Propina,,,CLP,${gross},${gross},0,caja@example.invalid`);
      continue;
    }
    const [name, category, sku, price] =
      SYNTHETIC_PRODUCTS[Math.floor(random() * SYNTHETIC_PRODUCTS.length)];
    const qty = random() < 0.85 ? 1 : 2;
    const gross = price * qty;
    const net = Math.round(gross / 1.19);
    const vat = gross - net;
    if (roll < 0.05) {
      lines.push(`${date},Reembolso,tx-${i},Tarjeta,-${qty},${name},${category},${sku},CLP,-${gross},-${net},-${vat},caja@example.invalid`);
    } else {
      lines.push(`${date},Venta,tx-${i},Tarjeta,${qty},${name},${category},${sku},CLP,${gross},${net},${vat},caja@example.invalid`);
    }
  }
  return lines.join("\n") + "\n";
}
