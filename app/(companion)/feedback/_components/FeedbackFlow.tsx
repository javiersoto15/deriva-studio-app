"use client";

import { type FormEvent, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";

import { useSubmitReview } from "../../../../src/api/hooks";
import { useEligibleOrders, useSendOrderFeedback } from "../../../../src/api/order-feedback";
import { feedbackCopy } from "../../../../src/companion/feedback-copy";
import { feedbackFailure, ORDER_COMMENT_MAX, orderFeedbackBody, pickSubject, type EligibleOrder, type OrderFeedback } from "../../../../src/companion/order-feedback";
import { isPersistedPendingReview } from "../../../../src/companion/review-submission";
import { useActiveBackendLocale } from "../../../../src/i18n/use-active-locale";
import { santiagoDay } from "../../../../src/lib/santiago";
import { OrderFeedbackFields, OrderFeedbackSent, SubjectChooser, type RatingLabels } from "./OrderFeedback";
import { FeedbackScreen, ReviewFields, ReviewSent, type ReviewSubmissionLabels } from "./ReviewSubmissionForm";

const MIN_REVIEW_LENGTH = 20;
const MAX_REVIEW_LENGTH = 1200;
type Draft = { rating: number; comment: string };
const EMPTY: Draft = { rating: 0, comment: "" };

export function FeedbackFlow() {
  const t = useTranslations("feedback");
  const locale = useActiveBackendLocale();
  const copy = feedbackCopy(locale);
  const wanted = useSearchParams().get("order")?.trim() || undefined;

  // ---- general review: unchanged, and independent of the purchase list ----
  const submit = useSubmitReview();
  const [rating, setRating] = useState(0);
  const [reviewBody, setReviewBody] = useState("");
  const [visitDate, setVisitDate] = useState("");
  const [todayDate, setTodayDate] = useState("");
  const [errorText, setErrorText] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  // Resolve the date after hydration so server and browser clocks cannot
  // disagree around Santiago midnight.
  useEffect(() => {
    const date = santiagoDay();
    setTodayDate(date);
    setVisitDate(date);
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorText(null);
    const trimmed = reviewBody.trim();
    if (rating < 1 || rating > 5) {
      setErrorText(t("rating_required"));
      return;
    }
    if (!visitDate || (todayDate && visitDate > todayDate)) {
      setErrorText(t("date_invalid"));
      return;
    }
    if (trimmed.length < MIN_REVIEW_LENGTH) {
      setErrorText(t("body_too_short", { count: MIN_REVIEW_LENGTH }));
      return;
    }
    if (trimmed.length > MAX_REVIEW_LENGTH) {
      setErrorText(t("body_too_long", { count: MAX_REVIEW_LENGTH }));
      return;
    }

    try {
      const review = await submit.mutateAsync({
        rating_overall: rating,
        review_body: trimmed,
        visit_date: visitDate,
        review_context: "place_only",
        language: locale
      });
      if (!isPersistedPendingReview(review)) throw new Error("Review response did not include a pending review ID");
      setSubmitted(true);
    } catch {
      // Keep the date, rating, and note in place so the member can retry.
      setErrorText(t("submit_error"));
    }
  }

  // ---- purchase feedback ----
  const eligible = useEligibleOrders(wanted);
  const send = useSendOrderFeedback();
  const [choice, setChoice] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [orderError, setOrderError] = useState<{ id: string; text: string } | null>(null);
  const [closed, setClosed] = useState<string[]>([]);
  const [done, setDone] = useState<string[]>([]);
  const [sent, setSent] = useState<{ order: EligibleOrder; feedback: OrderFeedback } | null>(null);

  const orders = (eligible.data ?? []).filter((order) => !done.includes(order.order_id));
  const { subject, notice } = pickSubject({ wanted, choice, items: orders, failed: eligible.isError });
  const order = subject.kind === "order" ? subject.order : null;
  const draft = (order && drafts[order.order_id]) || EMPTY;
  const setDraft = (patch: Partial<Draft>) => {
    if (!order) return;
    setOrderError(null);
    setDrafts((all) => ({ ...all, [order.order_id]: { ...(all[order.order_id] ?? EMPTY), ...patch } }));
  };

  async function onOrderSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!order || send.isPending) return;
    const ready = orderFeedbackBody(draft.rating, draft.comment);
    if ("error" in ready) {
      setOrderError({ id: order.order_id, text: ready.error === "rating" ? copy.ratingRequired : copy.tooLong(ORDER_COMMENT_MAX) });
      return;
    }
    setOrderError(null);
    try {
      const feedback = await send.mutateAsync({ orderId: order.order_id, body: ready.body });
      setDone((ids) => [...ids, order.order_id]);
      setChoice(null);
      setSent({ order, feedback });
    } catch (error) {
      // The rating and the comment stay as typed whatever went wrong.
      const kind = feedbackFailure(error);
      if (kind !== "failed") setClosed((ids) => [...ids, order.order_id]);
      setOrderError({ id: order.order_id, text: copy[kind === "unavailable" ? "unavailable" : kind === "already_sent" ? "alreadySent" : "failed"] });
    }
  }

  const ratingOptions = [1, 2, 3, 4, 5].map((option) => t("rating_option", { rating: option })) as ReviewSubmissionLabels["ratingOptionLabels"];
  const ratingLabels: RatingLabels = { aria: t("rating_aria"), options: ratingOptions, low: t("rating_low"), high: t("rating_high") };
  const labels: ReviewSubmissionLabels = {
    backActivity: t("back_activity"),
    skip: t("skip"),
    eyebrow: t("eyebrow"),
    title: t("title"),
    intro: t("intro"),
    visitDate: t("visit_date"),
    rating: t("rating"),
    ratingAria: ratingLabels.aria,
    ratingOptionLabels: ratingOptions,
    ratingLow: ratingLabels.low,
    ratingHigh: ratingLabels.high,
    bodyLabel: t("body_label"),
    bodyPlaceholder: t("body_placeholder"),
    bodyHint: t("body_hint", { count: MIN_REVIEW_LENGTH }),
    sending: t("sending"),
    submit: t("submit"),
    submittedEyebrow: t("submitted_eyebrow"),
    submittedTitle: t("submitted_title"),
    pendingModeration: t("pending_moderation"),
    backWallet: t("back_wallet")
  };

  if (submitted) return <ReviewSent labels={labels} />;
  if (sent) {
    return (
      <OrderFeedbackSent
        copy={copy}
        locale={locale}
        order={sent.order}
        feedback={sent.feedback}
        backLabel={labels.backWallet}
        onAnother={orders.length > 0 ? () => setSent(null) : undefined}
      />
    );
  }

  return (
    <FeedbackScreen labels={labels}>
      {eligible.isPending ? (
        <div role="status" className="c-pick__wait">
          <span className="c-pick__sr">{copy.loading}</span>
          <span className="c-skel" style={{ height: 20, width: "62%" }} />
          <span className="c-skel" style={{ height: 132 }} />
          <span className="c-skel" style={{ height: 52 }} />
        </div>
      ) : (
        <>
          {notice && (
            <div className="c-note c-pick__notice" role="status">
              <p>{notice === "load_failed" ? copy.loadFailed : copy.notEligible}</p>
              {notice === "load_failed" && <button type="button" className="c-link" onClick={() => void eligible.refetch()}>{copy.retry}</button>}
            </div>
          )}
          {orders.length > 0 && <SubjectChooser copy={copy} locale={locale} orders={orders} subject={subject} onChoose={setChoice} />}
          {order ? (
            <OrderFeedbackFields
              copy={copy}
              ratingLabels={ratingLabels}
              rating={draft.rating}
              comment={draft.comment}
              errorText={orderError?.id === order.order_id ? orderError.text : null}
              pending={send.isPending}
              closed={closed.includes(order.order_id)}
              onRatingChange={(next) => setDraft({ rating: next })}
              onCommentChange={(comment) => setDraft({ comment })}
              onSubmit={onOrderSubmit}
            />
          ) : (
            <ReviewFields
              labels={labels}
              rating={rating}
              reviewBody={reviewBody}
              visitDate={visitDate}
              todayDate={todayDate}
              errorText={errorText}
              pending={submit.isPending}
              onRatingChange={setRating}
              onReviewBodyChange={(body) => { setErrorText(null); setReviewBody(body.slice(0, MAX_REVIEW_LENGTH)); }}
              onVisitDateChange={(date) => { setErrorText(null); setVisitDate(date); }}
              onSubmit={onSubmit}
            />
          )}
        </>
      )}
    </FeedbackScreen>
  );
}
