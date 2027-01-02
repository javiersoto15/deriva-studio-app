import type { DeletionRequest, Reconciliation } from "./data";

export const NOTE_MAX = 1000;

const REASONS: Record<string, string> = {
  legacy_award_basis_missing: "Es una boleta antigua: no quedó guardado cómo se calcularon sus puntos.",
  award_basis_invalid: "El cálculo guardado de los puntos de esta boleta no es válido.",
  award_ledger_mismatch: "Los puntos registrados no coinciden con los que se dieron por esta boleta.",
  provider_receipt_mismatch: "La boleta que informa SumUp no coincide con la registrada.",
  provider_transaction_mismatch: "La transacción que informa SumUp no coincide con la registrada.",
  provider_purchase_date_mismatch: "La fecha de compra en SumUp no coincide con la registrada.",
  provider_amount_basis_mismatch: "El monto en SumUp no coincide con el que se usó para dar los puntos.",
  provider_currency_untrusted: "SumUp informa una moneda que no es pesos chilenos.",
  provider_status_untrusted: "SumUp informa un estado del pago que no se puede interpretar.",
  provider_refund_amount_unknown: "SumUp no informa cuánto se devolvió.",
  provider_refund_amount_regressed: "El monto devuelto en SumUp es menor que en la comprobación anterior.",
  ambiguous_refund_allocation: "La devolución es parcial y la compra tenía propina: no se sabe cuánto corresponde al consumo.",
  provider_event_requires_review: "SumUp registra un evento en este pago (devolución, contracargo u otro) que hay que mirar a mano.",
  insufficient_unused_points: "El miembro ya usó parte de estos puntos: su saldo no alcanzó para revertirlos todos."
};

/** Why a refund could not be settled automatically, for a manager who does not read codes. */
export function reviewReason(value: string | undefined): string {
  const code = value?.trim();
  if (!code) return "El servidor no indicó el motivo.";
  return REASONS[code] ?? `Motivo que esta pantalla no reconoce (${code}).`;
}

export type ResolveBody = { resolution: "reviewed"; note: string; checked_at: string };

/**
 * `checked_at` goes back byte for byte as the server sent it: it is how the
 * server tells that the manager decided on the version they were reading.
 */
export function resolveRequest(reconciliation: Pick<Reconciliation, "checked_at">, note: string): { body: ResolveBody } | { error: string } {
  const trimmed = note.trim();
  if (!trimmed) return { error: "Escribe qué revisaste." };
  if (trimmed.length > NOTE_MAX) return { error: `La nota no puede pasar de ${NOTE_MAX.toLocaleString("es-CL")} caracteres.` };
  if (!reconciliation.checked_at) return { error: "Este caso no tiene fecha de comprobación, así que no se puede resolver todavía." };
  return { body: { resolution: "reviewed", note: trimmed, checked_at: reconciliation.checked_at } };
}

/** What differs between the case the manager was reading and the one now on the server. */
export function changedFacts(before: Reconciliation, after: Reconciliation): string[] {
  const facts: [string, unknown, unknown][] = [
    ["puntos sin revertir", before.flagged_points, after.flagged_points],
    ["puntos revertidos", before.reversed_points, after.reversed_points],
    ["monto devuelto", before.last_refunded_clp, after.last_refunded_clp],
    ["motivo", before.review_reason, after.review_reason],
    ["estado", before.status, after.status],
    ["fecha de comprobación", before.checked_at, after.checked_at]
  ];
  return facts.filter(([, a, b]) => a !== b).map(([label]) => label);
}

/** The reply was lost or the server failed: the action may or may not have been applied. */
export const outcomeUnknown = (status: number) => status === 0 || status >= 500;

export function resolveFailure(status: number): string {
  if (outcomeUnknown(status)) return "No sabemos si se guardó: la respuesta no llegó. Actualizamos la lista. Si el caso sigue por revisar, guarda otra vez la misma nota: repetirla es seguro. Tu nota sigue aquí.";
  if (status === 400) return "El servidor no aceptó la nota. Revisa que tenga entre 1 y 1.000 caracteres.";
  if (status === 404) return "Este caso ya no existe. Cierra y actualiza la lista.";
  if (status === 401 || status === 403) return "Tu cuenta no puede resolver devoluciones. Sal y vuelve a entrar, o pide acceso.";
  return "El servidor no aceptó la revisión. No se guardó; tu nota sigue aquí.";
}

export type DeletionStage = "open" | "taken" | "processing";
// Every field is optional here on purpose: a missing flag must degrade safely, never crash or over-offer.
type Request = Partial<Pick<DeletionRequest, "assignment_id" | "assigned_to" | "processing_at" | "assigned_to_me" | "can_recover">>;

/** Where a request is: nobody has it, someone took it, or the deletion has begun. */
export function deletionStage(request: Pick<Request, "assignment_id" | "assigned_to" | "processing_at">): DeletionStage {
  if (request.processing_at) return "processing";
  return request.assignment_id || request.assigned_to ? "taken" : "open";
}

export type DeletionAction = "take" | "release" | "begin" | "complete" | "recover";

/**
 * What to offer on a row. The server says whose it is; when it does not, the
 * assignee's actions are offered anyway and a 409 explains. Recover is offered
 * only on the server's explicit word, and never on a case that is already yours.
 */
export function deletionActions(request: Request): DeletionAction[] {
  const stage = deletionStage(request);
  if (stage === "open") return ["take"];
  const own: DeletionAction[] = request.assigned_to_me === false ? [] : stage === "taken" ? ["begin", "release"] : ["complete"];
  return request.can_recover === true && request.assigned_to_me !== true ? [...own, "recover"] : own;
}

export type AssignmentBody = { assignment_id: string };

/** Begin is a commitment: it is sent only for a taken request, after the person ticked that they understand. */
export function beginRequest(request: Pick<Request, "assignment_id" | "processing_at">, understood: boolean): { body: AssignmentBody } | { error: string } {
  if (!request.assignment_id) return { error: "Esta solicitud no está tomada. Tómala antes de empezar." };
  if (request.processing_at) return { error: "Esta baja ya está en curso." };
  if (understood !== true) return { error: "Marca la casilla para confirmar que entiendes lo que cambia." };
  return { body: { assignment_id: request.assignment_id } };
}

export type CompleteBody = { assignment_id: string; attested: true };

/** Nothing is sent unless the deletion was begun here first and the person ticked the box themselves. */
export function completeRequest(request: Pick<Request, "assignment_id" | "processing_at">, attested: boolean): { body: CompleteBody } | { error: string } {
  if (!request.assignment_id) return { error: "Esta solicitud no está tomada. Tómala antes de registrar la baja." };
  if (!request.processing_at) return { error: "Primero marca la baja como en curso, y elimina los datos después." };
  if (attested !== true) return { error: "Marca la casilla para confirmar que los datos ya fueron eliminados." };
  return { body: { assignment_id: request.assignment_id, attested: true } };
}

/** Recover names the assignment being taken over, and only when the server allows it. */
export function recoverRequest(request: Pick<Request, "assignment_id" | "can_recover">, coordinated: boolean): { body: AssignmentBody } | { error: string } {
  if (request.can_recover !== true || !request.assignment_id) return { error: "Este caso no se puede recuperar." };
  if (coordinated !== true) return { error: "Marca la casilla para confirmar que coordinaste con quien tenía el caso." };
  return { body: { assignment_id: request.assignment_id } };
}

const CLOSED = "Esta solicitud ya se cerró: el miembro la retiró o alguien ya dejó constancia de la baja.";

/**
 * A 409 means the request is still open but changed hands or state; a 404 means
 * it closed, by withdrawal or by completion. A lost reply means we cannot tell
 * whether the step was applied, so the message never claims that it was not.
 */
export function deletionFailure(action: DeletionAction, status: number): string {
  if (outcomeUnknown(status)) {
    const unknown = "No sabemos si quedó registrado: la respuesta no llegó. Actualizamos la lista; mira en qué está el caso antes de hacer nada más.";
    if (action === "begin") return `${unknown} No elimines nada hasta verlo en curso. Si sigue sin empezar, puedes marcarlo otra vez: repetirlo es seguro.`;
    if (action === "complete") return `${unknown} Si el caso ya no aparece, es probable que la constancia sí se haya registrado.`;
    return unknown;
  }
  if (status === 404) {
    if (action === "begin") return `${CLOSED} No quedó en curso. No elimines nada.`;
    if (action === "complete") return `${CLOSED} Si no fuiste tú, no sigas con este caso.`;
    return `${CLOSED} No sigas con este caso.`;
  }
  if (status === 409) {
    if (action === "take") return "Otra persona la tomó antes o la solicitud cambió. Actualizamos la lista.";
    if (action === "release") return "No se pudo soltar: la solicitud cambió, ya está en curso o la tiene otra persona. Actualizamos la lista.";
    if (action === "begin") return "No quedó en curso: la solicitud cambió o la tiene otra persona. No elimines nada. Actualizamos la lista.";
    if (action === "recover") return "No se recuperó: el caso cambió de manos o de estado mientras tanto. Actualizamos la lista.";
    return "No se registró nada: la solicitud cambió o la tiene otra persona. Solo quien la tomó puede dejar constancia. Actualizamos la lista.";
  }
  if (status === 401 || status === 403) return action === "recover" ? "Solo dirección puede recuperar un caso." : "Tu cuenta no puede hacer esto. Sal y vuelve a entrar, o pide acceso.";
  return "El servidor no aceptó este paso. No se registró.";
}
