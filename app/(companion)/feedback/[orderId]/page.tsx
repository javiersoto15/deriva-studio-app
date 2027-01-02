import { redirect } from "next/navigation";
import { feedbackPath } from "../../../../src/lib/companion-links";

export default async function OrderFeedbackPage({ params }: { params: Promise<{ orderId: string }> }): Promise<never> {
  redirect(feedbackPath((await params).orderId));
}
