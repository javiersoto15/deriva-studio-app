"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { purchaseAmount, purchaseWhen, type FeedbackCopy } from "../../../../src/companion/feedback-copy";
import { ORDER_COMMENT_MAX, type EligibleOrder, type OrderFeedback, type Subject } from "../../../../src/companion/order-feedback";
import { RatingScale } from "../../../../src/ui/RatingScale";
import { FeedbackSent } from "./ReviewSubmissionForm";

const SHOWN = 3;

/** Pick a purchase or the visit as a whole. Native radios, so arrows and Space work as expected. */
export function SubjectChooser({ copy, locale, orders, subject, onChoose }: {
  copy: FeedbackCopy;
  locale: string;
  orders: EligibleOrder[];
  subject: Subject;
  onChoose: (choice: string) => void;
}) {
  const [all, setAll] = useState(false);
  const selected = subject.kind === "order" ? subject.order.order_id : "general";
  // The chosen purchase stays in view even when it is not among the latest.
  const first = orders.slice(0, SHOWN);
  const visible = all || orders.length <= SHOWN ? orders : subject.kind === "order" && !first.includes(subject.order) ? [...first.slice(0, SHOWN - 1), subject.order] : first;
  const hidden = orders.length - visible.length;
  return (
    <fieldset className="c-pick">
      <legend className="c-label">{copy.chooserLabel}</legend>
      <div className="c-list">
        {visible.map((order) => (
          <label key={order.order_id} className="c-pick__row">
            <input type="radio" name="feedback-subject" checked={selected === order.order_id} onChange={() => onChoose(order.order_id)} />
            <span className="c-pick__dot" aria-hidden="true" />
            <span className="c-pick__text">
              <strong>{copy.purchaseTitle(purchaseWhen(order.purchase_at, locale))}</strong>
              <span className="c-soft c-small">{copy.purchaseSub}</span>
            </span>
            <span className="c-num">{purchaseAmount(order.amount_clp)}</span>
          </label>
        ))}
        <label className="c-pick__row">
          <input type="radio" name="feedback-subject" checked={selected === "general"} onChange={() => onChoose("general")} />
          <span className="c-pick__dot" aria-hidden="true" />
          <span className="c-pick__text">
            <strong>{copy.generalTitle}</strong>
            <span className="c-soft c-small">{copy.generalSub}</span>
          </span>
        </label>
      </div>
      {hidden > 0 && <button type="button" className="c-link c-pick__more" onClick={() => setAll(true)}>{copy.morePurchases(hidden)}</button>}
    </fieldset>
  );
}

export type RatingLabels = { aria: string; options: [string, string, string, string, string]; low: string; high: string };

/** Purchase feedback: a rating, an optional comment, and where it goes. */
export function OrderFeedbackFields({ copy, ratingLabels, rating, comment, errorText, pending, closed, onRatingChange, onCommentChange, onSubmit }: {
  copy: FeedbackCopy;
  ratingLabels: RatingLabels;
  rating: number;
  comment: string;
  errorText: string | null;
  pending: boolean;
  /** The server said this purchase cannot take feedback; the text stays, the button goes. */
  closed: boolean;
  onRatingChange: (rating: number) => void;
  onCommentChange: (comment: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const length = comment.trim().length;
  return (
    <form onSubmit={onSubmit} noValidate className="c-form" style={{ gap: 24 }}>
      <div className="c-field">
        <span className="c-label">{copy.orderRating}</span>
        <RatingScale value={rating} onChange={onRatingChange} ariaLabel={ratingLabels.aria} optionLabels={ratingLabels.options} labels={[ratingLabels.low, ratingLabels.high]} />
      </div>

      <div className="c-field">
        <label htmlFor="order-feedback-comment" className="c-head">
          <span>{copy.commentLabel}</span>
          <span className="c-soft c-small c-pick__optional">{copy.optional}</span>
        </label>
        <textarea
          id="order-feedback-comment"
          className="c-textarea"
          value={comment}
          onChange={(event) => onCommentChange(event.target.value)}
          placeholder={copy.commentPlaceholder}
          rows={4}
          aria-describedby="order-feedback-note order-feedback-count"
        />
        <div className="c-head c-soft c-small">
          <span id="order-feedback-note">{copy.privateNote}</span>
          <span id="order-feedback-count" className="c-num" data-over={length > ORDER_COMMENT_MAX || undefined}>{length}/{ORDER_COMMENT_MAX}</span>
        </div>
      </div>

      {errorText ? <p role="alert" className="c-error">{errorText}</p> : null}
      {!closed && <button type="submit" className="c-btn" disabled={pending}>{pending ? copy.sending : copy.submitOrder}</button>}
    </form>
  );
}

/** Shown only once the server has stored the feedback. Says where it went, and nothing about points. */
export function OrderFeedbackSent({ copy, locale, order, feedback, backLabel, onAnother }: {
  copy: FeedbackCopy;
  locale: string;
  order: EligibleOrder;
  feedback: OrderFeedback;
  backLabel: string;
  onAnother?: () => void;
}) {
  const comment = feedback.comment?.trim();
  return (
    <FeedbackSent eyebrow={copy.sentEyebrow} title={copy.sentTitle}>
      <dl className="c-facts">
        <div><dt>{copy.factPurchase}</dt><dd>{purchaseWhen(order.purchase_at, locale)}</dd></div>
        <div><dt>{copy.factAmount}</dt><dd className="c-num">{purchaseAmount(order.amount_clp)}</dd></div>
        <div><dt>{copy.factRating}</dt><dd className="c-num">{copy.ratingValue(feedback.rating)}</dd></div>
      </dl>
      {comment && (
        <div className="c-pick__said">
          <p className="c-kicker">{copy.yourComment}</p>
          <p>{comment}</p>
        </div>
      )}
      <p className="c-soft c-small c-pick__where">{copy.privateNote}</p>
      <div className="c-actions">
        <Link href="/cartera" className="c-btn">{backLabel}</Link>
        {onAnother && <button type="button" className="c-btn c-btn--outline" onClick={onAnother}>{copy.another}</button>}
      </div>
    </FeedbackSent>
  );
}
