"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { KitchenRequestError, type KitchenAPI } from "../../../../src/kitchen-stock/client";
import { formatAmount, ingredientMatches, parseQuantity, previewCount } from "../../../../src/kitchen-stock/model";
import type { KitchenItem } from "../../../../src/kitchen-stock/types";
import {
  buildReceiptPayload,
  checkKey,
  classifyCandidates,
  clearPendingReceipt,
  draftProblems,
  effectiveChoice,
  lineOptions,
  lineProblem,
  localNow,
  needsDecision,
  readPendingReceipt,
  receiptRecovery,
  receivedAtISO,
  sameChoice,
  santiagoDayStart,
  writePendingReceipt,
  type LineChoice,
  type ReceiptDraft,
  type ReceiptDraftLine,
} from "../../../../src/kitchen-stock/receiving";
import { receiptErrorCopy, receiptProgress } from "../../../../src/kitchen-purchasing/receipts";
import type { Receipt, ReceiptCreate, ReceiptCandidate } from "../../../../src/kitchen-purchasing/types";

type Mode = "list" | "entry" | "review";
type Failure = { text: string; line?: number };

const storage = () => {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
};

const timeLabel = (iso?: string) =>
  iso
    ? new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso))
    : "";
const dayLabel = (iso: string) => {
  const fmt = (d: Date) => new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", day: "numeric", month: "short" }).format(d);
  const today = fmt(new Date());
  const yesterday = fmt(new Date(Date.now() - 86_400_000));
  const day = fmt(new Date(iso));
  return day === today ? "hoy" : day === yesterday ? "ayer" : day;
};
const qty = (value: string) => formatAmount(value);

const ACTION_LABEL: Record<string, string> = {
  add: "Sumó al stock",
  link_existing: "Vinculó una entrada ya registrada",
  included_in_count: "Ya estaba en un conteo",
};
const LINE_STATUS: Record<string, { label: string; tone: string }> = {
  pending: { label: "Por vincular", tone: "attention" },
  linked: { label: "Vinculada", tone: "ok" },
  costed: { label: "Costeada", tone: "done" },
};

function failureText(e: unknown): string {
  if (e instanceof KitchenRequestError) {
    if (e.status === 401) return "Tu sesión expiró. Vuelve a entrar; la recepción queda guardada para reintentar.";
    if (e.status === 403) return "Tu cuenta no tiene permiso para registrar recepciones.";
    const copy = receiptErrorCopy(e.code);
    if (copy) return copy;
    if (e.ambiguous) return "No supimos si se guardó. Se conservan los mismos datos para no registrarla dos veces.";
    if (e.status === 400) return "Revisa los datos de la recepción. No se guardó.";
  }
  return "No pudimos completar la solicitud. Revisa la conexión e inténtalo de nuevo.";
}

const emptyDraft = (): ReceiptDraft => ({ supplierName: "", supplierRut: "", reference: "", receivedAt: localNow(), lines: [] });

export function ReceivingView({
  api,
  accountId,
  items,
  onStockChanged,
  onBlockingChange,
  onReauthenticate,
}: {
  api: KitchenAPI;
  accountId: string;
  items: KitchenItem[];
  onStockChanged: () => void;
  onBlockingChange: (blocked: boolean) => void;
  onReauthenticate?: () => void;
}) {
  const [mode, setMode] = useState<Mode>("list");
  const [receipts, setReceipts] = useState<Receipt[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [listError, setListError] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [draft, setDraft] = useState<ReceiptDraft>(emptyDraft);
  const [search, setSearch] = useState("");
  const [checking, setChecking] = useState(false);
  const [entryError, setEntryError] = useState("");
  const [failure, setFailure] = useState<Failure | null>(null);
  const [pending, setPending] = useState<ReceiptCreate | null>(null);
  const [busy, setBusy] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const loadReceipts = useCallback(
    async (before?: string) => {
      setListError("");
      try {
        const page = await api.receipts(before);
        setReceipts((prev) => (before && prev ? [...prev, ...page.receipts] : page.receipts));
        setHasMore(page.receipts.length >= 50);
      } catch (e) {
        setListError(failureText(e));
      }
    },
    [api],
  );

  useEffect(() => {
    void loadReceipts();
    const stored = readPendingReceipt(storage(), accountId);
    if (stored) {
      setPending(stored);
      setMode("review");
    }
  }, [loadReceipts, accountId]);

  useEffect(() => {
    onBlockingChange(busy || pending !== null);
  }, [busy, pending, onBlockingChange]);
  useEffect(() => () => onBlockingChange(false), [onBlockingChange]);

  useEffect(() => {
    headingRef.current?.focus();
  }, [mode]);

  const suppliers = useMemo(() => {
    const seen = new Map<string, { name: string; rut?: string }>();
    for (const r of receipts ?? []) {
      const k = r.supplier_name.trim().toLowerCase();
      if (!seen.has(k)) seen.set(k, { name: r.supplier_name, rut: r.supplier_rut });
    }
    return [...seen.values()];
  }, [receipts]);

  const setLine = (itemId: string, patch: Partial<ReceiptDraftLine>) =>
    setDraft((d) => ({ ...d, lines: d.lines.map((l) => (l.itemId === itemId ? { ...l, ...patch } : l)) }));

  const matches = useMemo(
    () => ingredientMatches(items, search).filter((i) => !draft.lines.some((l) => l.itemId === i.id)),
    [items, search, draft.lines],
  );

  function startNew() {
    setDraft(emptyDraft());
    setFailure(null);
    setEntryError("");
    setNotice("");
    setMode("entry");
  }

  function addItem(item: KitchenItem) {
    if (!item.unit) return;
    setDraft((d) => ({ ...d, lines: [...d.lines, { itemId: item.id, quantity: "", evidence: "" }] }));
    setSearch("");
  }

  /** Ask the server what it already knows about each line around the arrival time. */
  async function checkLines(flags: Record<string, string[]> = {}): Promise<ReceiptDraftLine[] | null> {
    const iso = receivedAtISO(draft.receivedAt);
    if (!iso) return null;
    const dayStart = santiagoDayStart(iso);
    setChecking(true);
    try {
      const lines = await Promise.all(
        draft.lines.map(async (l) => {
          const key = checkKey(l, draft.receivedAt);
          const q = parseQuantity(l.quantity);
          if (!q || q === "0") return l;
          if (l.check?.key === key && !flags[l.itemId]) return l;
          const result = await api.receiptCandidates(l.itemId, { received_at: dayStart, quantity: q, limit: 100 });
          const item = byId.get(l.itemId) ?? { quantity: null };
          const check = classifyCandidates(result, iso, item, key, [...(l.check?.flagged ?? []), ...(flags[l.itemId] ?? [])]);
          const keep = l.choice && lineOptions(check).some((o) => sameChoice(o, l.choice!)) ? l.choice : undefined;
          return { ...l, check, choice: keep };
        }),
      );
      setDraft((d) => ({ ...d, lines }));
      return lines;
    } catch (e) {
      setEntryError(failureText(e));
      return null;
    } finally {
      setChecking(false);
    }
  }

  async function toReview() {
    setEntryError("");
    setFailure(null);
    const problems = draftProblems(draft);
    if (problems.length) return setEntryError(problems.join(" · "));
    const lines = await checkLines();
    if (!lines) return;
    const first = lines.find((l) => lineProblem(l, draft.receivedAt));
    if (first) {
      const p = lineProblem(first, draft.receivedAt);
      const name = byId.get(first.itemId)?.name ?? "un artículo";
      setEntryError(
        p === "quantity"
          ? `Falta la cantidad de ${name}.`
          : p === "choice"
            ? `${name}: elige qué pasó para no sumar dos veces.`
            : p === "evidence"
              ? `${name}: anota cómo lo sabes.`
              : p === "blocked"
                ? `${name} no tiene conteo físico. Cuéntalo en Stock antes de recibirlo.`
                : `Revisa ${name}.`,
      );
      return;
    }
    setMode("review");
  }

  async function send(payload: ReceiptCreate) {
    setBusy(true);
    setFailure(null);
    try {
      const receipt = await api.createReceipt(payload);
      clearPendingReceipt(storage(), accountId);
      setPending(null);
      setNotice(
        receipt.replayed
          ? `Esta recepción ya estaba registrada: ${receipt.supplier_name} · ${receipt.lines.length} artículos.`
          : `Recepción registrada: ${receipt.supplier_name} · ${receipt.lines.length} artículos. Queda por vincular a la factura.`,
      );
      setDraft(emptyDraft());
      setMode("list");
      onStockChanged();
      void loadReceipts();
    } catch (e) {
      const status = e instanceof KitchenRequestError ? e.status : null;
      const ambiguous = e instanceof KitchenRequestError ? e.ambiguous : true;
      const rec = receiptRecovery({ status, ambiguous });
      if (rec.keepRequest) {
        setPending(payload);
        setFailure({ text: failureText(e) });
        if (rec.reauthenticate) onReauthenticate?.();
        return;
      }
      // Definite refusal: not applied. Never resend silently; review and use a new id.
      clearPendingReceipt(storage(), accountId);
      setPending(null);
      const body = e instanceof KitchenRequestError ? (e.body as { line_number?: number; movement_id?: string; code?: string }) : null;
      const lineNumber = body?.line_number;
      const flagged =
        body?.code === "possible_existing_receipt" && lineNumber && body.movement_id && draft.lines[lineNumber - 1]
          ? { [draft.lines[lineNumber - 1].itemId]: [body.movement_id] }
          : {};
      setFailure({ text: failureText(e), line: lineNumber });
      setMode("entry");
      if (rec.recheck) {
        // Stock changed under us: drop every check so the cook sees fresh evidence.
        setDraft((d) => ({ ...d, lines: d.lines.map((l) => ({ ...l, check: flagged[l.itemId] ? l.check : undefined })) }));
        if (Object.keys(flagged).length) void checkLines(flagged);
      }
    } finally {
      setBusy(false);
    }
  }

  function confirm() {
    const payload = buildReceiptPayload(draft, crypto.randomUUID());
    writePendingReceipt(storage(), accountId, payload);
    setPending(payload);
    void send(payload);
  }

  // ---------- list ----------
  if (mode === "list")
    return (
      <section className="kitchen-receiving" aria-labelledby="receiving-title">
        <h2 id="receiving-title" className="stock-visually-hidden" ref={headingRef} tabIndex={-1}>
          Recepciones
        </h2>
        {notice && (
          <p className="kitchen-notice" role="status">
            {notice}
          </p>
        )}
        <button className="stock-button kitchen-receiving-new" onClick={startNew}>
          Nueva recepción
        </button>
        <p className="kitchen-help">
          Anota lo que llegó en las unidades del stock. Compras lo cruza con la factura; eso no vuelve a sumar.
        </p>
        {listError && (
          <div className="kitchen-callout" role="alert">
            <p>{listError}</p>
            <button className="stock-button stock-button--outline" onClick={() => void loadReceipts()}>
              Volver a intentar
            </button>
          </div>
        )}
        {receipts === null && !listError && <p role="status">Cargando recepciones…</p>}
        {receipts && receipts.length === 0 && <p className="kitchen-help">Todavía no hay recepciones registradas.</p>}
        {receipts && receipts.length > 0 && (
          <ul className="kitchen-receipts" aria-label="Recepciones registradas">
            {receipts.map((r) => {
              const p = receiptProgress(r);
              const expanded = open === r.id;
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    className="kitchen-receipt-row"
                    aria-expanded={expanded}
                    onClick={() => setOpen(expanded ? null : r.id)}
                  >
                    <span className="kitchen-receipt-name">
                      <strong>{r.supplier_name}</strong>
                      <span className="stock-mono">
                        {r.reference ? `Guía ${r.reference}` : "Sin guía"} · {dayLabel(r.received_at)} {timeLabel(r.received_at)} · {r.lines.length}{" "}
                        {r.lines.length === 1 ? "artículo" : "artículos"}
                      </span>
                    </span>
                    <span className={`kitchen-chip kitchen-chip--${p.tone}`}>{p.label}</span>
                  </button>
                  {expanded && (
                    <ul className="kitchen-receipt-lines">
                      {r.lines.map((l) => (
                        <li key={l.id}>
                          <span>
                            <strong>{byId.get(l.stock_item_id)?.name ?? "Ingrediente"}</strong>
                            <small>
                              {qty(l.quantity)} {l.stock_unit} · {ACTION_LABEL[l.stock_action] ?? l.stock_action}
                            </small>
                          </span>
                          <span className={`kitchen-chip kitchen-chip--${LINE_STATUS[l.status]?.tone ?? "muted"}`}>
                            {LINE_STATUS[l.status]?.label ?? l.status}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {hasMore && receipts && (
          <button className="stock-text-button" onClick={() => void loadReceipts(receipts[receipts.length - 1]?.id)}>
            Ver recepciones anteriores
          </button>
        )}
      </section>
    );

  // ---------- review / uncertain ----------
  if (mode === "review") {
    const payload = pending ?? buildReceiptPayload(draft, "preview");
    const uncertain = pending !== null && !busy;
    return (
      <section className="kitchen-receiving kitchen-receiving-flow" aria-labelledby="receiving-title">
        <p className="stock-mono kitchen-kicker">COCINA</p>
        <h2 id="receiving-title" ref={headingRef} tabIndex={-1}>
          Revisar recepción
        </h2>
        {uncertain && (
          <div className="kitchen-callout kitchen-callout--blocking" role="alert">
            <strong>Recepción sin confirmar</strong>
            <p>{failure?.text ?? "No supimos si se guardó. Se conservan los mismos datos para no registrarla dos veces."}</p>
            <button className="stock-button" onClick={() => void send(pending!)}>
              Reintentar la misma recepción
            </button>
          </div>
        )}
        <div className="kitchen-receipt-card">
          <strong>{payload.supplier_name}</strong>
          <span className="stock-mono">
            {payload.reference ? `Guía ${payload.reference}` : "Sin guía"}
            {payload.supplier_rut ? ` · RUT ${payload.supplier_rut}` : ""} · llegó {dayLabel(payload.received_at)} {timeLabel(payload.received_at)}
          </span>
        </div>
        <h3 className="kitchen-section-label">Qué pasa al confirmar</h3>
        <ul className={`kitchen-ledger${uncertain ? " is-muted" : ""}`}>
          {payload.lines.map((l) => {
            const item = byId.get(l.stock_item_id);
            const unit = item?.unit ?? "";
            const after = l.stock_action === "add" && item ? previewCount(item.quantity, "add", l.quantity) : null;
            const evidence = l.evidence ? `“${l.evidence}”` : "";
            return (
              <li key={l.stock_item_id}>
                <span>
                  <strong>
                    {item?.name ?? "Ingrediente"}
                    {l.stock_action !== "add" ? ` · ${qty(l.quantity)} ${unit}` : ""}
                  </strong>
                  <small>
                    {l.stock_action === "add"
                      ? "Suma al stock"
                      : l.stock_action === "link_existing"
                        ? "Vincula la entrada ya registrada · no suma"
                        : "Ya está en el conteo · no suma"}
                    {evidence && <><br />{evidence}</>}
                  </small>
                </span>
                <span className="kitchen-ledger-qty">
                  {l.stock_action === "add" ? (
                    after !== null && item?.quantity != null ? (
                      <>
                        <s>{qty(item.quantity)}</s> → <strong>{qty(after)} {unit}</strong>
                      </>
                    ) : (
                      <strong>+{qty(l.quantity)} {unit}</strong>
                    )
                  ) : (
                    <span className="kitchen-muted">{item?.quantity != null ? `${qty(item.quantity)} ${unit}` : ""}</span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="kitchen-help">Se confirma una sola vez. Compras la cruzará con la factura; eso no vuelve a mover el stock.</p>
        <div className="kitchen-receiving-foot">
          {uncertain ? (
            <p className="kitchen-help">Si sales, al volver verás esta misma recepción para reintentar.</p>
          ) : (
            <>
              <button className="stock-button" disabled={busy} onClick={confirm}>
                {busy ? "Confirmando…" : "Confirmar recepción"}
              </button>
              <button className="stock-text-button" disabled={busy} onClick={() => setMode("entry")}>
                Volver a editar
              </button>
            </>
          )}
        </div>
      </section>
    );
  }

  // ---------- entry ----------
  const iso = receivedAtISO(draft.receivedAt);
  return (
    <section className="kitchen-receiving kitchen-receiving-flow" aria-labelledby="receiving-title">
      <div className="kitchen-receiving-head">
        <div>
          <p className="stock-mono kitchen-kicker">COCINA{draft.supplierName.trim() ? ` · ${draft.supplierName.trim()}` : ""}</p>
          <h2 id="receiving-title" ref={headingRef} tabIndex={-1}>
            Nueva recepción
          </h2>
        </div>
        <button className="stock-icon-button" aria-label="Cancelar recepción" onClick={() => setMode("list")}>
          ×
        </button>
      </div>
      {failure && (
        <div className="kitchen-callout" role="alert">
          <strong>No se registró</strong>
          <p>{failure.text}</p>
        </div>
      )}
      <div className="kitchen-receiving-fields">
        <label className="kitchen-field kitchen-field--wide">
          <span>Proveedor</span>
          <input
            className="kitchen-input"
            list="kitchen-suppliers"
            value={draft.supplierName}
            maxLength={200}
            autoComplete="off"
            onChange={(e) => {
              const name = e.target.value;
              const known = suppliers.find((s) => s.name.toLowerCase() === name.trim().toLowerCase());
              setDraft((d) => ({ ...d, supplierName: name, supplierRut: known?.rut && !d.supplierRut ? known.rut : d.supplierRut }));
            }}
          />
          <datalist id="kitchen-suppliers">
            {suppliers.map((s) => (
              <option key={s.name} value={s.name} />
            ))}
          </datalist>
          {suppliers.length > 0 && <small>Sugeridos de recepciones anteriores</small>}
        </label>
        <label className="kitchen-field">
          <span>
            RUT <em>(opcional)</em>
          </span>
          <input className="kitchen-input" value={draft.supplierRut} autoComplete="off" onChange={(e) => setDraft((d) => ({ ...d, supplierRut: e.target.value }))} />
        </label>
        <label className="kitchen-field">
          <span>
            N° de guía <em>(opcional)</em>
          </span>
          <input className="kitchen-input" value={draft.reference} maxLength={200} autoComplete="off" onChange={(e) => setDraft((d) => ({ ...d, reference: e.target.value }))} />
        </label>
        <label className="kitchen-field">
          <span>Llegó</span>
          <input
            className="kitchen-input"
            type="datetime-local"
            value={draft.receivedAt}
            max={localNow()}
            onChange={(e) => setDraft((d) => ({ ...d, receivedAt: e.target.value }))}
          />
        </label>
      </div>

      <div className="kitchen-receiving-items">
        <div className="kitchen-section-row">
          <h3 className="kitchen-section-label">Qué llegó</h3>
          <span className="kitchen-help">
            {draft.lines.length} {draft.lines.length === 1 ? "artículo" : "artículos"}
          </span>
        </div>
        <label className="stock-visually-hidden" htmlFor="receiving-search">
          Buscar ingrediente para agregar
        </label>
        <input
          id="receiving-search"
          className="kitchen-input"
          type="search"
          placeholder="Buscar ingrediente para agregar…"
          value={search}
          autoComplete="off"
          onChange={(e) => setSearch(e.target.value)}
        />
        {matches.length > 0 && (
          <ul className="kitchen-matches" aria-label="Ingredientes encontrados">
            {matches.map((m) => (
              <li key={m.id}>
                <button type="button" disabled={!m.unit} onClick={() => addItem(m)}>
                  <span>
                    {m.name}
                    <small>{m.unit ? `Stock en ${m.unit} · ${m.quantity === null ? "sin conteo" : `hay ${qty(m.quantity)} ${m.unit}`}` : "Sin unidad de stock: fíjala en Stock primero"}</small>
                  </span>
                  <span aria-hidden="true">+</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {draft.lines.length === 0 && <p className="kitchen-help">Busca cada ingrediente que llegó y anota la cantidad.</p>}
        <ol className="kitchen-receiving-lines">
          {draft.lines.map((l, index) => {
            const item = byId.get(l.itemId);
            const fresh = l.check && l.check.key === checkKey(l, draft.receivedAt) ? l.check : undefined;
            const highlighted = failure?.line === index + 1;
            return (
              <li key={l.itemId} className={highlighted ? "is-flagged" : undefined}>
                <div className="kitchen-receiving-line">
                  <span className="kitchen-receipt-name">
                    <strong>{item?.name ?? "Ingrediente"}</strong>
                    <small>
                      Stock en {item?.unit} · {item?.quantity == null ? "sin conteo" : `hay ${qty(item.quantity)} ${item.unit}`}
                    </small>
                  </span>
                  <span className="kitchen-qty">
                    <input
                      className="kitchen-input"
                      inputMode="decimal"
                      aria-label={`Cantidad de ${item?.name ?? "ingrediente"} en ${item?.unit}`}
                      value={l.quantity}
                      onChange={(e) => setLine(l.itemId, { quantity: e.target.value })}
                    />
                    <span>{item?.unit}</span>
                  </span>
                  <button
                    type="button"
                    className="stock-text-button kitchen-remove"
                    aria-label={`Quitar ${item?.name ?? "ingrediente"}`}
                    onClick={() => setDraft((d) => ({ ...d, lines: d.lines.filter((x) => x.itemId !== l.itemId) }))}
                  >
                    Quitar
                  </button>
                </div>
                {fresh && iso && (needsDecision(fresh) || !lineOptions(fresh).length) && (
                  <LineDecision
                    line={l}
                    unit={item?.unit ?? ""}
                    check={fresh}
                    onChoice={(choice) => setLine(l.itemId, { choice })}
                    onEvidence={(evidence) => setLine(l.itemId, { evidence })}
                  />
                )}
              </li>
            );
          })}
        </ol>
        <p className="kitchen-help">
          Anota lo que contaste o pesaste, en la unidad del stock. Si la factura viene en kg y tú cuentas unidades, anota unidades.
        </p>
      </div>
      <div className="kitchen-receiving-foot">
        <button className="stock-button" disabled={checking || draft.lines.length === 0} onClick={() => void toReview()}>
          {checking ? "Revisando lo registrado…" : `Revisar ${draft.lines.length} ${draft.lines.length === 1 ? "artículo" : "artículos"}`}
        </button>
        {entryError ? (
          <p className="kitchen-help kitchen-attention" role="alert">
            {entryError}
          </p>
        ) : (
          <p className="kitchen-help">Al revisar aún no se guarda nada.</p>
        )}
      </div>
    </section>
  );
}

function LineDecision({
  line,
  unit,
  check,
  onChoice,
  onEvidence,
}: {
  line: ReceiptDraftLine;
  unit: string;
  check: NonNullable<ReceiptDraftLine["check"]>;
  onChoice: (c: LineChoice) => void;
  onEvidence: (v: string) => void;
}) {
  const options = lineOptions(check);
  const amount = `${qty(parseQuantity(line.quantity) ?? line.quantity)} ${unit}`;
  const chosen = line.choice ? effectiveChoice(line) : null;
  const name = `rc-${line.itemId}`;
  const candidate = (id: string): ReceiptCandidate | undefined =>
    [...check.sameDelivery, ...check.countsAfter].find((c) => c.movement_id === id);
  if (!options.length)
    return (
      <div className="kitchen-decision">
        <p className="kitchen-attention">Este ingrediente no tiene conteo físico. Cuéntalo en Stock antes de sumar una recepción.</p>
      </div>
    );
  const count = check.countsAfter[0];
  return (
    <div className="kitchen-decision" role="group" aria-label="Qué pasó con esta entrega">
      {check.sameDelivery.map((c) => (
        <p key={c.movement_id} className="kitchen-decision-fact">
          Después de que llegó se sumaron <strong>+{qty(c.quantity ?? "")} {unit}</strong> (hoy {timeLabel(c.recorded_at)}).
        </p>
      ))}
      {count && (
        <p className="kitchen-decision-fact">
          Se contó después de que llegó: <strong>{qty(count.quantity ?? "")} {unit}</strong> (hoy {timeLabel(count.observed_at)}). Ese conteo ya la incluye, así que no se
          puede sumar.
        </p>
      )}
      {(check.earlier.length > 0 || check.flagged.length > 0) && !check.sameDelivery.length && !count && (
        <p className="kitchen-decision-fact">Hoy ya hay otra entrada de {amount}. Confirma que esta es otra entrega para no sumar dos veces.</p>
      )}
      {options.map((o) => {
        const checked = chosen !== null && sameChoice(o, chosen);
        const c = o.action === "add" ? undefined : candidate(o.movementId);
        const title =
          o.action === "link_existing"
            ? "Es esta misma entrega"
            : o.action === "included_in_count"
              ? "Ya está en ese conteo"
              : check.countsAfter.length
                ? "Llegó después del conteo"
                : "Es otra entrega";
        const hint =
          o.action === "link_existing"
            ? `Vincula la entrada de ${timeLabel(c?.recorded_at)}. No suma de nuevo.`
            : o.action === "included_in_count"
              ? "Vincula el conteo. No suma."
              : `Suma ${amount}.`;
        return (
          <label key={o.action + ("movementId" in o ? o.movementId : "")} className={`kitchen-radio${checked ? " is-on" : ""}`}>
            <input type="radio" name={name} checked={checked} onChange={() => onChoice(o)} />
            <span>
              <strong>{title}</strong>
              <small>{hint}</small>
            </span>
          </label>
        );
      })}
      {chosen && chosen.action !== "add" && (
        <label className="kitchen-field kitchen-field--wide">
          <span>Cómo lo sabes</span>
          <input
            className="kitchen-input"
            value={line.evidence}
            maxLength={1000}
            placeholder={chosen.action === "included_in_count" ? "Ej.: la contamos al guardarla" : "Ej.: la anoté yo al llegar el camión"}
            onChange={(e) => onEvidence(e.target.value)}
          />
        </label>
      )}
      {count && <p className="kitchen-help">¿Llegó después de contar? Corrige la hora de llegada arriba.</p>}
    </div>
  );
}
