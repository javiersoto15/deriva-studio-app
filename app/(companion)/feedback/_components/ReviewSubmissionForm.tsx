"use client";

import Link from "next/link";
import { useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { BackGlyph, ConfirmedGlyph } from "../../../../src/companion/ui/Glyphs";
import { Paper, Room } from "../../../../src/companion/ui/Planes";
import { RatingScale } from "../../../../src/ui/RatingScale";

export type ReviewSubmissionLabels = {
  backActivity: string;
  skip: string;
  eyebrow: string;
  title: string;
  intro: string;
  visitDate: string;
  rating: string;
  ratingAria: string;
  ratingOptionLabels: [string, string, string, string, string];
  ratingLow: string;
  ratingHigh: string;
  bodyLabel: string;
  bodyPlaceholder: string;
  bodyHint: string;
  sending: string;
  submit: string;
  submittedEyebrow: string;
  submittedTitle: string;
  pendingModeration: string;
  backWallet: string;
};

type Fields = {
  labels: ReviewSubmissionLabels;
  rating: number;
  reviewBody: string;
  visitDate: string;
  todayDate: string;
  errorText: string | null;
  pending: boolean;
  onRatingChange: (rating: number) => void;
  onReviewBodyChange: (body: string) => void;
  onVisitDateChange: (date: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

/** The feedback screen: the Room with its way out, and the Sheet the form sits on. */
export function FeedbackScreen({ labels, children }: { labels: Pick<ReviewSubmissionLabels, "backActivity" | "skip" | "title">; children: ReactNode }) {
  return (
    <div className="c-ground">
      <main className="c-screen c-screen--tabs">
        <Room
          nav={
            <>
              <Link href="/actividad" className="c-back"><BackGlyph />{labels.backActivity}</Link>
              <Link href="/cartera" className="c-link">{labels.skip}</Link>
            </>
          }
        >
          <h1 className="c-h1">{labels.title}</h1>
        </Room>
        <Paper>{children}</Paper>
      </main>
    </div>
  );
}

/** Sent and stored: a short confirmed Room with the tick beside its label, then what was sent. */
export function FeedbackSent({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  // The form is gone, so move focus to what replaced it.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <div className="c-ground">
      <main className="c-screen c-screen--tabs">
        <section aria-live="polite" style={{ flex: 1, display: "flex", flexDirection: "column" }}>
          <Room tone="confirmed">
            <p className="c-confirmed"><ConfirmedGlyph /><span className="c-kicker">{eyebrow}</span></p>
            <h1 ref={heading} className="c-h2" tabIndex={-1}>{title}</h1>
          </Room>
          <Paper>{children}</Paper>
        </section>
      </main>
    </div>
  );
}

/** The general review: moderated, with a visit date and a written comment. */
export function ReviewFields({ labels, rating, reviewBody, visitDate, todayDate, errorText, pending, onRatingChange, onReviewBodyChange, onVisitDateChange, onSubmit }: Fields) {
  return (
    <>
      <p className="c-soft">{labels.intro}</p>

      <form onSubmit={onSubmit} noValidate className="c-form" style={{ gap: 24, paddingTop: 20 }}>
        <div className="c-field">
          <span className="c-label">{labels.rating}</span>
          <RatingScale
            value={rating}
            onChange={onRatingChange}
            ariaLabel={labels.ratingAria}
            optionLabels={labels.ratingOptionLabels}
            labels={[labels.ratingLow, labels.ratingHigh]}
          />
        </div>

        <div className="c-field">
          <label htmlFor="feedback-body">{labels.bodyLabel}</label>
          <textarea
            id="feedback-body"
            className="c-textarea"
            value={reviewBody}
            onChange={(event) => onReviewBodyChange(event.target.value)}
            placeholder={labels.bodyPlaceholder}
            minLength={20}
            maxLength={1200}
            rows={4}
            aria-describedby="feedback-body-hint feedback-body-count"
          />
          <div className="c-head c-soft c-small">
            <span id="feedback-body-hint">{labels.bodyHint}</span>
            <span id="feedback-body-count" className="c-num">{reviewBody.trim().length}/1200</span>
          </div>
        </div>

        <div className="c-field">
          <label htmlFor="feedback-visit-date">{labels.visitDate}</label>
          <div className="c-field__box">
            <input
              id="feedback-visit-date"
              className="c-field__input"
              type="date"
              required
              max={todayDate || undefined}
              value={visitDate}
              onChange={(event) => onVisitDateChange(event.target.value)}
            />
          </div>
        </div>

        {errorText ? <p role="alert" className="c-error">{errorText}</p> : null}
        <button type="submit" className="c-btn" disabled={pending}>{pending ? labels.sending : labels.submit}</button>
      </form>
    </>
  );
}

export function ReviewSent({ labels }: { labels: Pick<ReviewSubmissionLabels, "submittedEyebrow" | "submittedTitle" | "pendingModeration" | "backWallet"> }) {
  return (
    <FeedbackSent eyebrow={labels.submittedEyebrow} title={labels.submittedTitle}>
      <p className="c-soft">{labels.pendingModeration}</p>
      <div className="c-actions"><Link href="/cartera" className="c-btn">{labels.backWallet}</Link></div>
    </FeedbackSent>
  );
}

/** The general review on its own, as it is when there is no purchase to rate. */
export function ReviewSubmissionForm({ submitted, ...fields }: Fields & { submitted: boolean }) {
  if (submitted) return <ReviewSent labels={fields.labels} />;
  return <FeedbackScreen labels={fields.labels}><ReviewFields {...fields} /></FeedbackScreen>;
}
