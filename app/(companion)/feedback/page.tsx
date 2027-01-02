"use client";

import { Suspense } from "react";

import { FeedbackFlow } from "./_components/FeedbackFlow";

// /feedback, with an optional ?order=<order_id> that preselects a purchase.
// Reading the query needs a Suspense boundary.
export default function FeedbackPage() {
  return (
    <Suspense fallback={null}>
      <FeedbackFlow />
    </Suspense>
  );
}
