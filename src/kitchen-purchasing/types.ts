// Named aliases over the generated, pinned contract (contract.gen.ts).
// Never hand-write a field here that the backend schema does not declare.
import type { components } from "./contract.gen";

type S = components["schemas"];

export type Invoice = S["KitchenInvoice"];
export type InvoiceLine = Invoice["lines"][number];
export type ExtractedLine = NonNullable<InvoiceLine["extracted"]>;
export type InvoiceHeader = S["KitchenInvoiceHeader"];
export type ReviewLine = S["KitchenInvoiceReviewLine"];
export type InvoiceReview = S["KitchenInvoiceReview"];
export type InvoiceApproval = S["KitchenInvoiceApproval"];
export type ReviewState = NonNullable<Invoice["review_state"]>;
export type Settings = S["KitchenInvoiceSettings"];
export type SettingsUpdate = S["KitchenInvoiceSettingsUpdate"];
export type Problem = S["KitchenPurchasingProblem"];
export type PurchaseMapping = S["KitchenPurchaseMapping"];
export type ReceiptCandidates = S["KitchenReceiptCandidates"];
export type ReceiptCandidate = ReceiptCandidates["candidates"][number];
export type PurchasePrice = S["KitchenPurchasePrice"];
export type Recipe = S["KitchenRecipe"];
export type RecipeInput = S["KitchenRecipeInput"];
export type RecipeImpact = S["KitchenRecipeImpact"];
export type Course = NonNullable<Recipe["course"]>;
export type SalesImport = S["KitchenSalesImport"];
export type SalesLine = S["KitchenSalesImportLine"];
export type SalesProduct = NonNullable<SalesImport["products"]>[number];
export type SalesReview = S["KitchenSalesReview"];
export type SalesMapping = SalesReview["mappings"][number];
export type SalesEvidence = NonNullable<SalesReview["evidence"]>[number];
export type ExecutiveChoice = NonNullable<SalesEvidence["executive_choices"]>[number];
export type RefundDisposition = NonNullable<SalesEvidence["refund_disposition"]>;
export type PortionInput = S["KitchenPortionPreviewInput"];
export type PortionPreview = S["KitchenPortionPreview"];
export type ContributionInput = S["KitchenContributionInput"];
export type ContributionReport = S["KitchenContributionReport"];
export type ContributionGap = NonNullable<ContributionReport["gaps"]>[number];

export const COURSES: { id: Course; label: string }[] = [
  { id: "entrada", label: "Entrada" },
  { id: "fondo", label: "Fondo" },
  { id: "bebida", label: "Bebida" },
  { id: "queque", label: "Queque" },
];

/** Read-only pickers sourced from existing admin endpoints. */
export type MenuItemOption = {
  id: string;
  name: string;
  section?: string;
  price_clp?: number;
  /** Carta category id from /admin/menu (e.g. "coffee", "breakfast"). */
  category?: string;
};
export type ExecutiveCourseName = { course: Course; name: string };
export type Ingredient = { id: string; name: string; unit: string | null };

// Costos de carta (backend PR #4 contract).
export type CostCoverage = S["KitchenCostCoverage"];
export type CostNoEffectReason = S["KitchenCostNoEffectReason"];
export type MenuCostSnapshot = S["KitchenMenuCostSnapshot"];
export type MenuCostItem = S["KitchenMenuCostItem"];
export type MenuCostLastChange = S["KitchenMenuCostLastChange"];
export type CostTimeline = S["KitchenCostTimeline"];
export type CostTimelineEvent = S["KitchenCostTimelineEvent"];
export type CostIngredientChange = S["KitchenCostIngredientChange"];
export type CostInvoiceReference = S["KitchenCostInvoiceReference"];
export type CostBasis = CostTimeline["basis"];

// Kitchen receiving (backend feat/kitchen-receiving contract).
export type Receipt = S["KitchenReceipt"];
export type ReceiptLine = S["KitchenReceiptLine"];
export type ReceiptLineStatus = ReceiptLine["status"];
export type ReceiptList = S["KitchenReceiptList"];
export type ReceiptCreate = S["KitchenReceiptCreate"];
export type ReceiptCreateLine = S["KitchenReceiptCreateLine"];
export type ReceiptStockAction = S["KitchenReceiptStockAction"];
