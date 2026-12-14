/**
 * GENERATED — do not edit by hand.
 * Kitchen purchasing contract subset of deriva-studio-api docs/openapi.yaml
 * pinned at af3d05f78ea3d39f43ec280da59962670ff23690 (sha256 c3b4f05c03264bde5c28e0f7f99e2bdfc5a637ad51288b71c507d4e9025541cb).
 * Regenerate: node scripts/kitchen-purchasing-types.mjs <openapi.yaml> <sha>
 */
export interface paths {
    "/admin/kitchen-stock/items/{item_id}/receipt-candidates": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List existing delivery movements or physical counts
         * @description Kitchen stock roles. Returns inventory evidence with actor_name blank. Receipt confirmation revalidates the selected movement and revision.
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
    "/admin/kitchen-stock/receipts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List confirmed kitchen deliveries
         * @description Kitchen_stock, staff, manager, and owner endpoint. Returns deliveries newest first with receipt-line matching status. Responses are no-store.
         */
        get: {
            parameters: {
                query?: {
                    /** @description Receipt ID from the last row on the previous page. */
                    before?: string;
                    limit?: number;
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Confirmed deliveries. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenReceiptList"];
                    };
                };
                /** @description Invalid pagination. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                401: components["responses"]["Unauthorized"];
                403: components["responses"]["Forbidden"];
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
         * Confirm a kitchen delivery
         * @description Kitchen_stock, staff, manager, and owner endpoint. Records actual quantities in existing stock units. Records the receipt and all its stock changes in one transaction. A line already recorded in stock can reference its existing movement or a physical count. Exact retries by the same actor return the existing receipt. Responses are no-store.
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
                    "application/json": components["schemas"]["KitchenReceiptCreate"];
                };
            };
            responses: {
                /** @description Existing delivery with replayed set to true and current receipt-line matching status. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenReceipt"];
                    };
                };
                /** @description Confirmed delivery. */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenReceipt"];
                    };
                };
                /** @description Invalid delivery, quantity, stock unit, or evidence. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                401: components["responses"]["Unauthorized"];
                403: components["responses"]["Forbidden"];
                /** @description Conflicting retry, stale stock revision, or stock movement or count requires review. */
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
    "/admin/kitchen-stock/receipts/{receipt_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Read a confirmed kitchen delivery
         * @description Kitchen_stock, staff, manager, and owner endpoint. Responses are no-store.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    receipt_id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Confirmed delivery. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenReceipt"];
                    };
                };
                /** @description Invalid receipt ID. */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                401: components["responses"]["Unauthorized"];
                403: components["responses"]["Forbidden"];
                /** @description Receipt was not found. */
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
         * @description Manager and owner endpoint. Responses are no-store. Replaces the reviewed draft snapshot. Confirm, modify, or exclude every extracted XML line. An explicit save_mapping stores a revision-checked supplier mapping. PDF suggestions can be corrected or excluded, and overlooked lines can be added. When matching a receipt, use its line IDs for all included lines. All matches must refer to the same receipt. If the receipt includes a supplier RUT, it must match the invoice's supplier RUT. Replacing a matched review cannot silently drop all links while retaining included lines.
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
         * @description Manager and owner endpoint. Responses are no-store. Sync mode and per-line receiving decisions are checked inside the transaction. Exact retries return the stored result. Price-only DTE credits link an approved purchase and never move stock. Receipt-linked approval requires delivery confirmation and matching quantities for comparable measures, including kg/g and L/ml. It publishes costs without writing stock movements.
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
    "/admin/kitchen-costs/menu": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Read the kitchen cost snapshot for all active carta items
         * @description Manager and owner endpoint. Responses are no-store. Includes every active item, even without a recipe or a price. Coffee and beverage items are outside kitchen scope. The service date selects the effective recipe and bounds eligible invoice issue dates. The as-of instant bounds eligible invoice approvals. The most recent eligible issue date determines the price, using approval instant and invoice ID to resolve ties.
         */
        get: {
            parameters: {
                query?: {
                    /** @description Effective service date in Santiago. Defaults to the current Santiago date. */
                    service_date?: string;
                    /** @description Knowledge cutoff as a non-future RFC3339 instant. Defaults to now. */
                    as_of?: string;
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Cost and coverage snapshot. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenMenuCostSnapshot"];
                    };
                };
                /** @description Invalid service date, knowledge cutoff, date range, basis, or subject identifier. */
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
                /** @description The cost data could not be read or reconciled. */
                500: {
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
    "/admin/kitchen-costs/menu-items/{menu_item_id}/timeline": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Read replacement cost history for a carta dish
         * @description Manager and owner endpoint. Responses are no-store. Approved invoice events are grouped by Santiago calendar day, with one end-of-day cost point and ordered invoice sources. Pending invoices and missing data appear separately. Fixed basis holds the selected recipe version constant. Historical basis uses the version effective and known at each point.
         */
        get: {
            parameters: {
                query: {
                    /** @description First Santiago calendar date. The inclusive range may contain up to 366 days. */
                    from: string;
                    /** @description Last Santiago calendar date, inclusive. Cannot be after today in Santiago. */
                    to: string;
                    basis?: "fixed" | "historical";
                };
                header?: never;
                path: {
                    menu_item_id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Cost baseline and ordered history events. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenCostTimeline"];
                    };
                };
                /** @description Invalid service date, knowledge cutoff, date range, basis, or subject identifier. */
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
                /** @description The menu item or saved recipe does not exist. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description The cost data could not be read or reconciled. */
                500: {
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
    "/admin/kitchen-costs/recipes/{recipe_id}/timeline": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Read replacement cost history for a saved recipe subject
         * @description Manager and owner endpoint. Responses are no-store. Supports dated Menú Ejecutivo options identified by their recipe ID. Fixed basis pins the supplied recipe version; historical basis follows effective versions of the same subject.
         */
        get: {
            parameters: {
                query: {
                    /** @description First Santiago calendar date. The inclusive range may contain up to 366 days. */
                    from: string;
                    /** @description Last Santiago calendar date, inclusive. Cannot be after today in Santiago. */
                    to: string;
                    basis?: "fixed" | "historical";
                };
                header?: never;
                path: {
                    recipe_id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Cost baseline and ordered history events. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenCostTimeline"];
                    };
                };
                /** @description Invalid service date, knowledge cutoff, date range, basis, or subject identifier. */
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
                /** @description The menu item or saved recipe does not exist. */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["KitchenPurchasingProblem"];
                    };
                };
                /** @description The cost data could not be read or reconciled. */
                500: {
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
        ErrorResponse: {
            error: string;
        };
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
        /** @enum {string} */
        KitchenCostCoverage: "costed" | "missing_prices" | "no_recipe" | "outside_kitchen";
        KitchenCostIngredientChange: {
            stock_item_id: string;
            name: string;
            unit: string;
            /** @description Unit for the previous unit cost, included when the recipe's stock unit changed. */
            previous_unit?: string;
            previous_unit_cost_clp: string | null;
            new_unit_cost_clp: string | null;
            portion_delta_clp: string | null;
        };
        KitchenCostInvoiceReference: {
            invoice_id: string;
            folio: string;
            supplier_name: string;
            supplier_rut: string;
            /** @description Invoice issue date in YYYY-MM-DD, or empty if a pending invoice has not been identified. */
            issue_date: string;
            /** Format: date-time */
            approved_at: string | null;
            is_credit: boolean;
        };
        /** @enum {string} */
        KitchenCostNoEffectReason: "same_unit_price" | "superseded_by_newer_issue" | "incomplete_coverage" | "offsetting_cost_changes" | "rounded_to_same_cost" | "recipe_not_effective" | "issue_after_service_date";
        KitchenCostRecipeSummary: {
            id: string;
            version: number;
            /** Format: date */
            effective_from: string;
            yield_portions: string;
        };
        KitchenCostTimeline: {
            /** @enum {string} */
            basis: "fixed" | "historical";
            /** Format: date */
            from: string;
            /** Format: date */
            to: string;
            /** @description Recipe version held constant when basis is fixed. */
            recipe: components["schemas"]["KitchenCostRecipeSummary"] | null;
            baseline: components["schemas"]["KitchenCostTimelineBaseline"];
            events: components["schemas"]["KitchenCostTimelineEvent"][];
        };
        KitchenCostTimelineBaseline: {
            /**
             * Format: date
             * @description Santiago service date before the start of the requested range.
             */
            service_date: string;
            /** Format: date-time */
            as_of: string;
            cost_clp: number | null;
            coverage: components["schemas"]["KitchenCostCoverage"];
            /** @enum {string|null} */
            reason: "no_baseline" | null;
        };
        KitchenCostTimelineEvent: {
            /**
             * @description A price eligibility event records a previously approved invoice becoming eligible on its issue date.
             * @enum {string}
             */
            type: "invoice_approval" | "recipe_version" | "pending_invoice" | "price_eligibility" | "gap";
            /**
             * Format: date
             * @description Santiago calendar day of invoice approval, when applicable.
             */
            approved_on: string | null;
            /** @enum {string} */
            reason?: "no_baseline" | "no_recipe" | "missing_price";
            point: components["schemas"]["KitchenCostTimelinePoint"];
            sources?: components["schemas"]["KitchenCostTimelineSource"][];
            invoices?: components["schemas"]["KitchenCostInvoiceReference"][];
            changed_ingredients?: components["schemas"]["KitchenCostIngredientChange"][];
            recipe_version?: {
                from: components["schemas"]["KitchenCostRecipeSummary"] | null;
                to: components["schemas"]["KitchenCostRecipeSummary"] | null;
            };
            previous_cost_clp?: number | null;
            new_cost_clp?: number | null;
            change_clp?: number | null;
            /** @description Authoritative chart value at point.as_of. Use one closing value per day. Earlier same-day events carry intermediate previous and new values for attribution. */
            closing_cost_clp?: number | null;
        };
        KitchenCostTimelinePoint: {
            /** Format: date */
            service_date: string;
            /**
             * Format: date-time
             * @description End-of-day cutoff for the Santiago service date, or the current instant for today.
             */
            as_of: string;
        };
        KitchenCostTimelineSource: {
            invoice_id: string;
            /** Format: date-time */
            approved_at: string;
            /** @enum {string} */
            effect: "price_change" | "no_effect";
            no_effect_reason?: components["schemas"]["KitchenCostNoEffectReason"];
            changed_ingredients: components["schemas"]["KitchenCostIngredientChange"][];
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
            /**
             * Format: uuid
             * @description ID of the confirmed receipt line associated with this invoice line.
             */
            receipt_line_id?: string;
            /** @description Positive original quantity in the purchase unit for a receipt-linked line. */
            billed_quantity?: string;
            /** @description The operator confirms the receipt line represents the full purchase quantity billed on this line. */
            delivery_confirmed?: boolean;
            /** @description Invoiced quantity expressed in the stock unit. Derived from the receipt if linked. */
            invoiced_quantity?: string;
            /** @description Actual received quantity in the stock unit. Derived from the receipt if linked. */
            received_quantity?: string;
            /** @description Fixed purchase-to-stock conversion. Omit when matching a receipt. */
            conversion?: string;
            movement_id?: string;
            evidence?: string;
            exempt?: boolean;
            save_mapping?: boolean;
            /** @enum {string} */
            decision: "confirm" | "modify" | "exclude";
            /** @enum {string} */
            cost_basis?: "net" | "gross_nonrecoverable";
            /**
             * @description Omit when matching a receipt. Reviewed lines linked to a receipt return an empty value.
             * @enum {string}
             */
            stock_action?: "add" | "link_existing" | "included_in_count" | "";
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
        KitchenMenuCostItem: {
            menu_item_id: string;
            name: string;
            category_id: string;
            /** @description Current gross carta selling price in CLP. */
            price_clp: number;
            /** @description Gross selling price with IVA removed, rounded to integer CLP. */
            net_price_clp: number;
            /** @enum {string} */
            cost_scope: "kitchen" | "outside_kitchen";
            recipe: components["schemas"]["KitchenCostRecipeSummary"] | null;
            coverage: components["schemas"]["KitchenCostCoverage"];
            /** @description Complete invoice-backed replacement cost per portion. Null if coverage is incomplete. */
            portion_cost_clp: number | null;
            food_cost_pct: string | null;
            missing_stock_item_ids: string[];
            last_change: components["schemas"]["KitchenMenuCostLastChange"] | null;
            pending_invoice_ids: string[];
        };
        /** @description Effect of the most recent relevant approval, evaluated on the snapshot recipe. Its pricing day is capped at the approval day. */
        KitchenMenuCostLastChange: {
            /** Format: date-time */
            approved_at: string;
            /** Format: date */
            issue_date: string;
            invoice_ids: string[];
            previous_cost_clp: number | null;
            new_cost_clp: number | null;
            change_clp: number | null;
            /** @description Percentage change, or null when a comparable nonzero baseline is unavailable. */
            change_pct: string | null;
            /** @enum {string} */
            kind: "increase" | "decrease" | "no_effect" | "first_cost";
            no_effect_reason: components["schemas"]["KitchenCostNoEffectReason"] | null;
            moved_stock_item_ids: string[];
        };
        KitchenMenuCostSnapshot: {
            /** Format: date */
            service_date: string;
            /** Format: date-time */
            as_of: string;
            totals: {
                costed: number;
                missing_prices: number;
                no_recipe: number;
                outside_kitchen: number;
                active: number;
            };
            items: components["schemas"]["KitchenMenuCostItem"][];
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
            /** @description CLP per stock unit. */
            unit_cost_clp?: string;
            /** @description Original quantity in the billed purchase unit. Present for receipt-linked original purchases. */
            billed_quantity?: string;
            /** @description Decimal CLP per billed purchase unit using the selected cost basis. Present for receipt-linked original purchases. */
            billed_unit_cost_clp?: string;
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
        KitchenReceipt: {
            /** Format: uuid */
            id: string;
            supplier_name: string;
            supplier_rut?: string;
            reference?: string;
            /** Format: date-time */
            received_at: string;
            /** Format: date-time */
            created_at: string;
            replayed: boolean;
            lines: components["schemas"]["KitchenReceiptLine"][];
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
        KitchenReceiptCreate: {
            request_id: string;
            supplier_name: string;
            /** @description Chilean supplier RUT, when known. */
            supplier_rut?: string;
            /** @description Optional delivery guide or other supplier reference. A reference can be used once per supplier RUT. */
            reference?: string;
            /**
             * Format: date-time
             * @description When the delivery arrived. Must be at or before the current time.
             */
            received_at: string;
            /** @description Each stock item may appear once on a receipt. */
            lines: components["schemas"]["KitchenReceiptCreateLine"][];
        };
        KitchenReceiptCreateLine: {
            stock_item_id: string;
            /** @description Positive quantity actually delivered in the existing stock unit. */
            quantity: components["schemas"]["KitchenStockQuantity"];
            expected_revision: number;
            stock_action: components["schemas"]["KitchenReceiptStockAction"];
            /** @description Required for link_existing and included_in_count. */
            movement_id?: string;
            /** @description Evidence for the selected stock action. Required for link_existing and included_in_count. */
            evidence?: string;
            /** @description Similar stock additions the operator confirmed were for other deliveries. */
            distinct_receipt_movement_ids?: string[];
        };
        KitchenReceiptLine: {
            /** Format: uuid */
            id: string;
            stock_item_id: string;
            stock_unit: string;
            quantity: components["schemas"]["KitchenStockQuantity"];
            movement_id: string;
            stock_action: components["schemas"]["KitchenReceiptStockAction"];
            /**
             * @description Waiting for an invoice match, linked to an invoice draft, or linked to an approved invoice.
             * @enum {string}
             */
            status: "pending" | "linked" | "costed";
        };
        KitchenReceiptList: {
            receipts: components["schemas"]["KitchenReceipt"][];
        };
        /**
         * @description Add the delivered quantity, reuse an existing addition, or reference a count that already includes it.
         * @enum {string}
         */
        KitchenReceiptStockAction: "add" | "link_existing" | "included_in_count";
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
                stock_item_name?: string;
                supplier_name?: string;
                folio?: string;
                /** Format: date */
                issue_date?: string;
                /** Format: date-time */
                approved_at?: string;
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
        /**
         * @description Nonnegative exact decimal, at most 999999999.999. Canonical responses omit trailing fractional zeros; no unit conversion.
         * @example 1.5
         */
        KitchenStockQuantity: string;
    };
    responses: {
        /** @description Authenticated identity does not have the Deriva-controlled role required for this endpoint. */
        Forbidden: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/json": components["schemas"]["ErrorResponse"];
            };
        };
        /** @description Missing or invalid bearer token. */
        Unauthorized: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/json": components["schemas"]["ErrorResponse"];
            };
        };
    };
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export type operations = Record<string, never>;
