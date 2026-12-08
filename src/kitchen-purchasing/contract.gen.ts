/**
 * GENERATED — do not edit by hand.
 * Kitchen purchasing contract subset of deriva-studio-api docs/openapi.yaml
 * pinned at 9db1158eb3b102b1d730ffd30bcc47f39a02d23e (sha256 68909f4a1ecf2cfef4b905c558cf18e06092e9423ea494ec89c8d97703bda7b8).
 * Regenerate: node scripts/kitchen-purchasing-types.mjs <openapi.yaml> <sha>
 */
export interface paths {
    "/admin/kitchen-invoices": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List kitchen invoices
         * @description Manager and owner endpoint. Responses are no-store.
         */
        get: {
            parameters: {
                query?: {
                    before?: string;
                    limit?: number;
                    /** @description Exact Chilean supplier RUT, with or without dots. */
                    supplier_rut?: string;
                    /** @description Filters before pagination. */
                    review_state?: "needs_review" | "ready" | "approved_synced" | "approved_unsynced" | "credit_linked";
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Success. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            invoices: components["schemas"]["KitchenInvoice"][];
                        };
                    };
                };
                /** @description Invalid input or a reviewed line requires correction. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Authentication required. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Role lacks permission. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Postgres storage is required. */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        /**
         * Upload a kitchen invoice
         * @description Manager and owner endpoint. Responses are no-store. Uploads one DTE XML document or one PDF as a raw request body, up to 10 MiB. XML populates extracted lines. PDF pre-fills editable suggestions from embedded text or OCR when possible. Extraction warnings identify incomplete reading. No inventory posting occurs.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/xml": string;
                    "application/pdf": string;
                    "application/octet-stream": string;
                };
            };
            responses: {
                /** @description Success. */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenInvoice"];
                    };
                };
                /** @description Invalid input or a reviewed line requires correction. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Authentication required. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Role lacks permission. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Duplicate source or invoice, stale revision, incompatible stock, or conflicting retry. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Original exceeds the upload size limit. */
                413: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Postgres is required or the upload service is at capacity. Retry a busy upload. */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/kitchen-invoices/{invoice_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Read a kitchen invoice
         * @description Manager and owner endpoint. Responses are no-store.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    invoice_id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Success. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenInvoice"];
                    };
                };
                /** @description Invalid input or a reviewed line requires correction. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Authentication required. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Role lacks permission. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Record was not found. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Postgres storage is required. */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * Review kitchen invoice lines
         * @description Manager and owner endpoint. Responses are no-store. Replaces the reviewed draft snapshot. Confirm, modify, or exclude every extracted XML line. An explicit save_mapping stores a revision-checked supplier mapping. PDF suggestions can be corrected or excluded, and overlooked lines can be added.
         */
        patch: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    invoice_id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": components["schemas"]["KitchenInvoiceReview"];
                };
            };
            responses: {
                /** @description Success. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenInvoice"];
                    };
                };
                /** @description Invalid input or a reviewed line requires correction. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Authentication required. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Role lacks permission. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Record was not found. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Duplicate source or invoice, stale revision, incompatible stock, or conflicting retry. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Postgres storage is required. */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        trace?: never;
    };
    "/admin/kitchen-invoices/{invoice_id}/source": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Download an original invoice
         * @description Manager and owner endpoint. Responses are no-store. Returns the stored PDF or XML. The default is an attachment. Use inline for the original preview.
         */
        get: {
            parameters: {
                query?: {
                    disposition?: "inline" | "attachment";
                };
                header?: never;
                path: {
                    invoice_id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Success. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/pdf": string;
                        "application/xml": string;
                    };
                };
                /** @description Invalid input or a reviewed line requires correction. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Authentication required. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Role lacks permission. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Record was not found. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Postgres storage is required. */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/kitchen-invoices/{invoice_id}/approve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Approve a reviewed kitchen invoice
         * @description Manager and owner endpoint. Responses are no-store. Sync mode and per-line receiving decisions are checked inside the transaction. Exact retries return the stored result. Price-only DTE credits link an approved purchase and never move stock.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    invoice_id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": components["schemas"]["KitchenInvoiceApproval"];
                };
            };
            responses: {
                /** @description Success. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenInvoice"];
                    };
                };
                /** @description Invalid input or a reviewed line requires correction. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Authentication required. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Role lacks permission. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Record was not found. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Duplicate source or invoice, stale revision, incompatible stock, or conflicting retry. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Postgres storage is required. */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/kitchen-purchasing/settings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Read kitchen invoice sync setting
         * @description Manager and owner endpoint. Responses are no-store.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Success. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenInvoiceSettings"];
                    };
                };
                /** @description Invalid input or a reviewed line requires correction. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Authentication required. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Role lacks permission. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Postgres storage is required. */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * Set kitchen invoice stock sync
         * @description Owner endpoint. The setting applies to future approvals. Responses are no-store.
         */
        patch: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": components["schemas"]["KitchenInvoiceSettingsUpdate"];
                };
            };
            responses: {
                /** @description Success. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenInvoiceSettings"];
                    };
                };
                /** @description Invalid input or a reviewed line requires correction. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Authentication required. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Role lacks permission. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Duplicate source or invoice, stale revision, incompatible stock, or conflicting retry. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Postgres storage is required. */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        trace?: never;
    };
    "/admin/kitchen-ingredients/{item_id}/purchase-prices": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Read ingredient purchase prices
         * @description Manager and owner endpoint. Responses are no-store. Returns approved purchases and price corrections in chronological purchase order, with comparable supplier price changes and invoice references.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    item_id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Success. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            prices: components["schemas"]["KitchenPurchasePrice"][];
                        };
                    };
                };
                /** @description Invalid input or a reviewed line requires correction. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Authentication required. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Role lacks permission. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Record was not found. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Postgres storage is required. */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/kitchen-recipes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List effective kitchen recipe versions
         * @description Manager and owner endpoint. Responses are no-store. Pass service_date in Santiago calendar days.
         */
        get: {
            parameters: {
                query: {
                    service_date: string;
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Success. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            recipes: components["schemas"]["KitchenRecipe"][];
                        };
                    };
                };
                /** @description Invalid input or a reviewed line requires correction. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Authentication required. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Role lacks permission. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Postgres storage is required. */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        /**
         * Create a kitchen recipe version
         * @description Manager and owner endpoint. Responses are no-store. Use a Deriva menu item or a dated Menú Ejecutivo course and option. expected_version zero creates the first version.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": components["schemas"]["KitchenRecipeInput"];
                };
            };
            responses: {
                /** @description Success. */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenRecipe"];
                    };
                };
                /** @description Invalid input or a reviewed line requires correction. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Authentication required. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Role lacks permission. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Duplicate source or invoice, stale revision, incompatible stock, or conflicting retry. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Postgres storage is required. */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/kitchen-invoices/{invoice_id}/cost-impact": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Compare recipe replacement costs before and after approval
         * @description Manager and owner endpoint. Responses are no-store. The service date defaults to the invoice issue date. Missing prices are returned as coverage gaps.
         */
        get: {
            parameters: {
                query?: {
                    service_date?: string;
                };
                header?: never;
                path: {
                    invoice_id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Success. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            impacts: components["schemas"]["KitchenRecipeImpact"][];
                        };
                    };
                };
                /** @description Invalid input or a reviewed line requires correction. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Authentication required. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Role lacks permission. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Record was not found. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Duplicate source or invoice, stale revision, incompatible stock, or conflicting retry. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Postgres storage is required. */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/kitchen-reports/contribution": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Calculate kitchen contribution and depletion
         * @description Manager and owner endpoint. Responses are no-store. Uses reviewed, normalized sales/refund/tip rows and reconciled stock counts. Invoice-backed replacement estimates, not inventory valuation. Missing inputs are returned as gaps.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": components["schemas"]["KitchenContributionInput"];
                };
            };
            responses: {
                /** @description Success. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenContributionReport"];
                    };
                };
                /** @description Invalid input or a reviewed line requires correction. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Authentication required. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Role lacks permission. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Postgres storage is required. */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/kitchen-ingredients/{item_id}/purchase-mappings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List supplier aliases for a kitchen ingredient
         * @description Manager and owner endpoint. Use GET /admin/kitchen-stock to select an ingredient.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    item_id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Saved supplier mappings. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            mappings?: components["schemas"]["KitchenPurchaseMapping"][];
                        };
                    };
                };
                /** @description Authentication required. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Role lacks permission. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Ingredient does not exist. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/kitchen-ingredients/{item_id}/receipt-candidates": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List existing delivery movements or physical counts
         * @description Manager and owner endpoint. Approval revalidates the chosen movement and current stock revision.
         */
        get: {
            parameters: {
                query?: {
                    received_at?: string;
                    /** @description Positive decimal stock quantity. Filters delivery movements only. */
                    quantity?: string;
                    limit?: number;
                };
                header?: never;
                path: {
                    item_id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Qualified and unclaimed delivery movements and physical count candidates. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenReceiptCandidates"];
                    };
                };
                /** @description Invalid date, quantity, or limit. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Authentication required. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Role lacks permission. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Ingredient does not exist. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/kitchen-sales-imports": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List recent SumUp imports
         * @description Manager and owner endpoint. Responses are no-store.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Success. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            imports: components["schemas"]["KitchenSalesImport"][];
                        };
                    };
                };
                /** @description Invalid input. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Authentication required. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Insufficient role. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Record not found. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Existing import, stale review, or unreviewed import. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Postgres is required or upload capacity was reached. */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        /**
         * Ingest the SumUp detailed sales export
         * @description Manager and owner endpoint. Responses are no-store. Upload the raw Chilean item-line sales CSV. An import is a review draft. Identical uploads return existing_import_id with a conflict.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "text/csv": string;
                };
            };
            responses: {
                /** @description Success. */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenSalesImport"];
                    };
                };
                /** @description Invalid input. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Authentication required. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Insufficient role. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Record not found. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Existing import, stale review, or unreviewed import. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description CSV exceeds the 8 MiB limit. */
                413: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Postgres is required or upload capacity was reached. */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/kitchen-sales-imports/{import_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Read source rows and product groups
         * @description Manager and owner endpoint. Responses are no-store.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    import_id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Success. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenSalesImport"];
                    };
                };
                /** @description Invalid input. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Authentication required. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Insufficient role. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Record not found. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Existing import, stale review, or unreviewed import. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Postgres is required or upload capacity was reached. */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/kitchen-sales-imports/{import_id}/review": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Review kitchen sales mappings
         * @description Manager and owner endpoint. Responses are no-store. Assign each product group to a menu item, Menú Ejecutivo, or exclusion. Only explicitly supplied choices and refund evidence are recorded.
         */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    import_id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": components["schemas"]["KitchenSalesReview"];
                };
            };
            responses: {
                /** @description Success. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenSalesImport"];
                    };
                };
                /** @description Invalid input. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Authentication required. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Insufficient role. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Record not found. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Existing import, stale review, or unreviewed import. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Postgres is required or upload capacity was reached. */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/kitchen-recipes/portion-preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Preview replacement cost per recipe portion
         * @description Manager and owner endpoint. Responses are no-store. Provide a saved recipe ID effective on the service date, or a draft batch with ingredient quantities and usable portion yield. Prices and fees are net CLP per portion. A preview does not save a version.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": components["schemas"]["KitchenPortionPreviewInput"];
                };
            };
            responses: {
                /** @description Success. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPortionPreview"];
                    };
                };
                /** @description Invalid input. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Authentication required. */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Insufficient role. */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Record not found. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Existing import, stale review, or unreviewed import. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description Postgres is required or upload capacity was reached. */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        KitchenContributionInput: {
            /**
             * Format: uuid
             * @description A reviewed import. Provide this or sales.
             */
            sales_import_id?: string;
            /** Format: date */
            from: string;
            /** Format: date */
            to: string;
            /** Format: date-time */
            as_of?: string;
            service_days: number;
            fixed_cost_allocation_clp?: number;
            sales?: {
                id: string;
                units?: string;
                menu_item_id?: string;
                refunded_sale_id?: string;
                /** Format: date */
                service_date: string;
                /** @enum {string} */
                kind: "sale" | "refund" | "tip";
                net_clp: number;
                variable_fees_clp?: number;
                executive?: boolean;
                executive_choices?: {
                    /** @enum {string} */
                    course: "entrada" | "fondo" | "bebida" | "queque";
                    option: string;
                }[];
                /** @enum {string} */
                refund_disposition?: "served" | "not_served" | "unknown";
            }[];
            /** @description Reviewed observations in each ingredient's stock unit. Omit an unknown quantity or pass an empty string. Pass "0" to confirm that a quantity is zero. Each stock item may appear once. */
            stock?: {
                stock_item_id: string;
                unit: string;
                opening?: string;
                closing?: string;
                received?: string;
                transfer_in?: string;
                transfer_out?: string;
                supplier_returns?: string;
                waste?: string;
                staff_use?: string;
            }[];
        } & (unknown | unknown);
        KitchenContributionReport: {
            sales_import_id?: string;
            variable_fees_incomplete?: boolean;
            /** Format: date */
            from?: string;
            /** Format: date */
            to?: string;
            /** Format: date-time */
            as_of?: string;
            service_days?: number;
            net_sales_clp?: number;
            tips_excluded_clp?: number;
            variable_fees_clp?: number;
            known_replacement_cogs_clp?: number;
            replacement_cogs_clp?: number | null;
            contribution_clp?: number | null;
            fixed_cost_allocation_clp?: number | null;
            after_fixed_costs_clp?: number | null;
            contribution_margin_pct?: string | null;
            items?: Record<string, never>[];
            depletion?: components["schemas"]["KitchenStockDepletion"][];
            gaps?: {
                source_id?: string;
                code?: string;
                detail?: string;
            }[];
        };
        KitchenInvoice: {
            id: string;
            /**
             * @description Ready means review is saved and no known receipt evidence gaps block the currently configured sync mode.
             * @enum {string}
             */
            review_state?: "needs_review" | "ready" | "approved_synced" | "approved_unsynced" | "credit_linked";
            lines_pending?: number;
            lines_blocking?: number;
            /** @enum {string} */
            kind: "xml" | "pdf";
            header: components["schemas"]["KitchenInvoiceHeader"];
            /**
             * @description Availability of PDF suggestions. Every invoice still requires an operator review.
             * @enum {string}
             */
            extraction_status?: "extracted" | "partial" | "needs_review";
            /** @enum {string} */
            extraction_method?: "text" | "ocr" | "mixed";
            extraction_warnings?: string[];
            lines: {
                number?: number;
                extracted?: {
                    number?: number;
                    amount_clp?: number;
                    sku?: string;
                    description?: string;
                    detail?: string;
                    unit?: string;
                    quantity?: string;
                    unit_price?: string;
                    tax_indicator?: string;
                    exempt?: boolean;
                    uncertain_fields?: string[];
                    sku_ambiguous?: boolean;
                };
                review?: components["schemas"]["KitchenInvoiceReviewLine"];
                suggested_mapping?: {
                    stock_item_id?: string;
                    stock_unit?: string;
                    conversion?: string;
                    revision?: number;
                };
                posted_movement_id?: string;
            }[];
            revision: number;
            /** Format: date-time */
            created_at: string;
            /** Format: date-time */
            approved_at?: string;
            approved_by?: string;
            applied_sync?: components["schemas"]["KitchenInvoiceSettings"];
            gross_amounts?: boolean;
            adjustments?: Record<string, never>[];
            references?: Record<string, never>[];
        };
        KitchenInvoiceApproval: {
            expected_revision: number;
            expected_settings_revision: number;
            request_id: string;
        };
        KitchenInvoiceHeader: {
            supplier_rut: string;
            supplier_name: string;
            document_type: string;
            folio: string;
            original_invoice_id?: string;
            adjustment_evidence?: string;
            /** Format: date */
            issue_date: string;
            net_clp: number;
            exempt_clp: number;
            iva_clp: number;
            total_clp: number;
            net_adjustment_clp?: number;
            exempt_adjustment_clp?: number;
        };
        KitchenInvoiceReview: {
            expected_revision: number;
            header: components["schemas"]["KitchenInvoiceHeader"];
            lines: components["schemas"]["KitchenInvoiceReviewLine"][];
        };
        KitchenInvoiceReviewLine: {
            number: number;
            credit_line_number?: number;
            amount_clp: number;
            cost_clp?: number;
            mapping_revision?: number;
            stock_revision?: number;
            description: string;
            sku?: string;
            purchase_unit?: string;
            pack?: string;
            stock_item_id?: string;
            stock_unit?: string;
            invoiced_quantity?: string;
            received_quantity?: string;
            conversion?: string;
            movement_id?: string;
            evidence?: string;
            exempt?: boolean;
            save_mapping?: boolean;
            /** @enum {string} */
            decision: "confirm" | "modify" | "exclude";
            /** @enum {string} */
            cost_basis?: "net" | "gross_nonrecoverable";
            /** @enum {string} */
            stock_action?: "add" | "link_existing" | "included_in_count";
            /** Format: date-time */
            received_at?: string;
            distinct_receipt_movement_ids?: string[];
        };
        KitchenInvoiceSettings: {
            stock_sync_enabled: boolean;
            revision: number;
            updated_by?: string;
            updated_by_name?: string;
            /** Format: date-time */
            updated_at?: string;
        };
        KitchenInvoiceSettingsUpdate: {
            stock_sync_enabled: boolean;
            expected_revision: number;
        };
        KitchenPortionPreview: {
            recipe_id?: string;
            /** Format: date */
            service_date: string;
            yield_portions: string;
            ingredients: {
                stock_item_id?: string;
                unit?: string;
                batch_quantity?: string;
                quantity_per_portion?: string;
                invoice_id?: string;
                unit_cost_clp?: string;
                batch_cost_clp?: string | null;
                portion_cost_clp?: string | null;
            }[];
            missing_stock_item_ids: string[];
            batch_cost_clp: number | null;
            portion_cost_clp: number | null;
            contribution_clp: number | null;
            food_cost_pct: string | null;
        };
        KitchenPortionPreviewInput: {
            /** Format: date */
            service_date: string;
            recipe_id?: string;
            yield_portions?: string;
            lines?: {
                stock_item_id: string;
                unit: string;
                quantity: string;
            }[];
            net_selling_price_clp?: number;
            variable_fee_clp?: number;
        };
        KitchenPurchaseMapping: {
            supplier_rut?: string;
            supplier_name?: string;
            product_key?: string;
            source_label?: string;
            purchase_unit?: string;
            pack?: string;
            stock_unit?: string;
            conversion?: string;
            revision?: number;
            /** Format: date-time */
            reviewed_at?: string;
        };
        KitchenPurchasePrice: {
            invoice_id?: string;
            original_invoice_id?: string;
            supplier_rut?: string;
            stock_item_id?: string;
            stock_unit?: string;
            product_key?: string;
            purchase_unit?: string;
            pack?: string;
            invoiced_quantity?: string;
            received_quantity?: string;
            cost_basis?: string;
            unit_cost_clp?: string;
            change_clp?: string;
            change_percent?: string;
            admitted_cost_clp?: string;
            unreceived_cost_clp?: string;
            line_number?: number;
            cost_clp?: number;
            /** Format: date */
            issue_date?: string;
            /** Format: date-time */
            approved_at?: string;
        };
        KitchenPurchasingProblem: {
            error: string;
            code: string;
            detail?: string;
            line_number?: number;
            field?: string;
            movement_id?: string;
            existing_invoice_id?: string;
            existing_import_id?: string;
            latest?: components["schemas"]["KitchenInvoice"];
            latest_settings?: components["schemas"]["KitchenInvoiceSettings"];
        };
        KitchenReceiptCandidates: {
            stock_revision: number;
            stock_unit: string | null;
            candidates: {
                movement_id?: string;
                /** @enum {string} */
                action?: "link_existing" | "included_in_count";
                quantity?: string;
                /** Format: date-time */
                observed_at?: string;
                /** Format: date-time */
                recorded_at?: string;
                revision?: number;
                actor_id?: string;
                actor_name?: string;
            }[];
        };
        KitchenRecipe: {
            menu_item_id?: string;
            option?: string;
            yield_portions: string;
            /** Format: date */
            executive_date?: string;
            /** Format: date */
            effective_from: string;
            /** @enum {string} */
            course?: "entrada" | "fondo" | "bebida" | "queque";
            lines: {
                stock_item_id: string;
                unit: string;
                quantity: string;
            }[];
            id: string;
            version: number;
            /** Format: date-time */
            created_at: string;
        };
        KitchenRecipeEstimate: {
            portion_cost_clp?: number | null;
            missing_stock_item_ids?: string[];
            ingredients?: {
                stock_item_id?: string;
                invoice_id?: string;
                unit_cost_clp?: string;
            }[];
        };
        KitchenRecipeImpact: {
            recipe?: components["schemas"]["KitchenRecipe"];
            previous?: components["schemas"]["KitchenRecipeEstimate"];
            current?: components["schemas"]["KitchenRecipeEstimate"];
            change_clp?: number | null;
        };
        KitchenRecipeInput: {
            menu_item_id?: string;
            option?: string;
            yield_portions: string;
            /** Format: date */
            executive_date?: string;
            /** Format: date */
            effective_from: string;
            /** @enum {string} */
            course?: "entrada" | "fondo" | "bebida" | "queque";
            lines: {
                stock_item_id: string;
                unit: string;
                quantity: string;
            }[];
            expected_version: number;
        };
        KitchenSalesImport: {
            /** Format: uuid */
            id: string;
            /** Format: date */
            from: string;
            /** Format: date */
            to: string;
            /** Format: date-time */
            created_at: string;
            /** Format: date-time */
            reviewed_at?: string;
            revision: number;
            line_count: number;
            included_lines: number;
            products?: {
                key?: string;
                name?: string;
                sku?: string;
                category?: string;
                rows?: number;
            }[];
            lines?: components["schemas"]["KitchenSalesImportLine"][];
        };
        KitchenSalesImportLine: {
            source_row?: number;
            /** @description Local time shown in the SumUp export. */
            service_time?: string;
            id: string;
            name: string;
            category?: string;
            sku?: string;
            units?: string;
            product_key?: string;
            /** Format: date */
            service_date: string;
            /** @enum {string} */
            kind: "sale" | "refund" | "tip";
            net_clp: number;
            gross_clp?: number;
            vat_clp?: number;
            excluded: boolean;
            sale?: {
                id?: string;
                units?: string;
                menu_item_id?: string;
                refunded_sale_id?: string;
                refund_disposition?: string;
                /** Format: date */
                service_date?: string;
                /** @enum {string} */
                kind?: "sale" | "refund" | "tip";
                net_clp?: number;
                variable_fee_unknown?: boolean;
                variable_fees_clp?: number;
                executive?: boolean;
                executive_choices?: {
                    /** @enum {string} */
                    course: "entrada" | "fondo" | "bebida" | "queque";
                    option: string;
                }[];
            };
        };
        KitchenSalesReview: {
            expected_revision: number;
            mappings: {
                product_key: string;
                /** @enum {string} */
                scope: "menu_item" | "executive" | "exclude";
                menu_item_id?: string;
            }[];
            evidence?: {
                line_id: string;
                executive_choices?: {
                    /** @enum {string} */
                    course: "entrada" | "fondo" | "bebida" | "queque";
                    option: string;
                }[];
                refunded_sale_id?: string;
                /** @enum {string} */
                refund_disposition?: "unknown" | "served" | "not_served";
                variable_fees_clp?: number;
            }[];
        };
        /** @description Reconciliation for one reviewed ingredient in its stock unit. Unknown results are null. */
        KitchenStockDepletion: {
            stock_item_id: string;
            unit: string;
            /** @description Opening plus receipts and transfer-in, less closing, transfer-out and supplier returns. */
            observed: string | null;
            /** @description Quantity estimated from the available recipes and reviewed sales. */
            known_recipe_usage: string | null;
            /** @description Recipe usage plus waste and staff use when coverage is complete. */
            expected: string | null;
            /** @description Observed depletion minus expected depletion when both are known. */
            unexplained: string | null;
            /** @description Observed depletion divided by the number of service days. */
            observed_per_service_day: string | null;
            /** @description Closing quantity divided by positive observed depletion per service day. */
            days_of_cover: string | null;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export type operations = Record<string, never>;
