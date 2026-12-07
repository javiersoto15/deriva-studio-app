export declare const SYNTHETIC_PRODUCTS: ReadonlyArray<readonly [string, string, string, number]>;
export declare function generateSumUpCSV(
  rows: number,
  options?: { seed?: number; days?: number; startDay?: string },
): string;
