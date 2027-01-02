import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { OrderFeedbackFields, OrderFeedbackSent, SubjectChooser, type RatingLabels } from "../../app/(companion)/feedback/_components/OrderFeedback";
import { feedbackCopy } from "../../src/companion/feedback-copy";

const copy = feedbackCopy("es");
const orders = Array.from({ length: 6 }, (_, n) => ({ order_id: `ord_${n}`, purchase_at: "2026-12-31T18:54:00Z", amount_clp: 10000 + n }));
const ratingLabels: RatingLabels = { aria: "Calificación de 1 a 5", options: ["1", "2", "3", "4", "5"], low: "No fue lo esperado", high: "Me encantó" };
const count = (html: string, needle: string) => html.split(needle).length - 1;

test("the chooser keeps the linked purchase visible and always offers the general review", () => {
  const html = renderToStaticMarkup(createElement(SubjectChooser, { copy, locale: "es-CL", orders, subject: { kind: "order", order: orders[5] }, onChoose: () => {} }));
  assert.equal(count(html, 'type="radio"'), 4);
  assert.match(html, /\$10\.005/);
  assert.match(html, /Mi visita en general/);
  assert.match(html, /Ver 3 compras más/);
  assert.equal(count(html, "checked"), 1);
  const few = renderToStaticMarkup(createElement(SubjectChooser, { copy, locale: "es-CL", orders: orders.slice(0, 2), subject: { kind: "general" }, onChoose: () => {} }));
  assert.equal(count(few, 'type="radio"'), 3);
  assert.doesNotMatch(few, /compras más/);
});

test("the purchase form says it is private and optional, and drops the button once the server closed it", () => {
  const props = { copy, ratingLabels, rating: 4, comment: "Tibio", errorText: null, pending: false, closed: false, onRatingChange: () => {}, onCommentChange: () => {}, onSubmit: () => {} };
  const html = renderToStaticMarkup(createElement(OrderFeedbackFields, props));
  assert.match(html, /Opcional/);
  assert.match(html, /No se publica/);
  assert.match(html, /Enviar al equipo/);
  assert.doesNotMatch(html, /type="date"/);
  const closed = renderToStaticMarkup(createElement(OrderFeedbackFields, { ...props, closed: true, errorText: copy.alreadySent }));
  assert.match(closed, /role="alert"/);
  assert.match(closed, />Tibio</);
  assert.doesNotMatch(closed, /type="submit"/);
});

test("the confirmed state is compact, names what was sent and promises nothing", () => {
  const html = renderToStaticMarkup(createElement(OrderFeedbackSent, {
    copy,
    locale: "es-CL",
    order: orders[0],
    feedback: { order_id: "ord_0", rating: 4, comment: "Tibio", created_at: "2027-01-01T10:00:00Z" },
    backLabel: "Volver a Puntos",
    onAnother: () => {}
  }));
  assert.match(html, /c-room--confirmed/);
  assert.match(html, /class="c-confirmed"/);
  assert.match(html, /4 de 5/);
  assert.match(html, /Tibio/);
  assert.match(html, /Opinar sobre otra compra/);
  // "Volver a Puntos" is the name of a tab, not a promise.
  assert.doesNotMatch(html.replace("Volver a Puntos", ""), /punto|moderaci|publicarla/i);
  assert.doesNotMatch(html, /<form/);
});
