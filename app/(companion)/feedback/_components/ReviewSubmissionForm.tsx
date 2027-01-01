"use client";

import Link from "next/link";
import type { FormEvent } from "react";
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

export function ReviewSubmissionForm({
  labels,
  rating,
  reviewBody,
  visitDate,
  todayDate,
  errorText,
  pending,
  submitted,
  onRatingChange,
  onReviewBodyChange,
  onVisitDateChange,
  onSubmit
}: {
  labels: ReviewSubmissionLabels;
  rating: number;
  reviewBody: string;
  visitDate: string;
  todayDate: string;
  errorText: string | null;
  pending: boolean;
  submitted: boolean;
  onRatingChange: (rating: number) => void;
  onReviewBodyChange: (body: string) => void;
  onVisitDateChange: (date: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <div className="c-ground">
      <main className="c-screen c-screen--tabs">
        {submitted ? (
          <section aria-live="polite" style={{ flex: 1, display: "flex", flexDirection: "column" }}>
            <Room tone="confirmed">
              <ConfirmedGlyph />
              <p className="c-kicker">{labels.submittedEyebrow}</p>
              <h1 className="c-h1">{labels.submittedTitle}</h1>
            </Room>
            <Paper>
              <p className="c-soft">{labels.pendingModeration}</p>
              <div className="c-actions"><Link href="/cartera" className="c-btn">{labels.backWallet}</Link></div>
            </Paper>
          </section>
        ) : (
          <>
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
            <Paper>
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
            </Paper>
          </>
        )}
      </main>
    </div>
  );
}
