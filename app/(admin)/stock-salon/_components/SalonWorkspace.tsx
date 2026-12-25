"use client";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  salonAPI,
  SalonRequestError,
  requestMessage,
  type SalonAPI,
} from "../../../../src/salon-stock/client";
import {
  LOCATIONS,
  type Location,
  type WithdrawalLocation,
  type SalonItem,
  type Snapshot,
  type ItemHistoryPage,
  type WithdrawalPage,
} from "../../../../src/salon-stock/types";
import {
  countLabel,
  formatAmount,
  formatObservation,
  formatMoment,
  formatShare,
  locationLabel,
  normalizeName,
  parseQuantity,
  prepareWithdrawal,
  previewCount,
} from "../../../../src/salon-stock/model";
import {
  clearPending,
  confirmsCurrentItems,
  readPending,
  recoveryDecision,
  writePending,
  type PendingMutation,
} from "../../../../src/salon-stock/pending";
import {
  CreateEditor,
  CountEditor,
  WithdrawalEditor,
  MovementList,
  SharePanel,
  SourceNotes,
  type CreateDraft,
  type CountDraft,
  type WithdrawalDraft,
} from "./SalonEditors";
import {
  CountEntry,
  CountReview,
  RefillEditor,
  RefillReview,
  LinkExceptions,
  type LinkDraft,
  TransferEditor,
  ReceiptEditor,
  FridgeDetail,
  CorrectionEditor,
  type CountDraftMap,
  type TransferDraft,
  type ReceiptDraft,
  type CorrectionDraft,
} from "./SalonOperations";
import {
  buildCountRows,
  buildRefillRows,
  checkTransfer,
  confirmedItems,
  refillLines,
  isCountOnly,
  linkExceptions,
  compatibleLocations,
  productInLocation,
  latestObservations,
  linkedDestinations,
  type CountResult,
  type OperationsSnapshot,
  type OperationResult,
  type RefillDraftMap,
  type RefillRow,
  type StockObservation,
} from "../../../../src/salon-stock/operations";
export type SalonPanel =
  | { kind: "create"; draft: CreateDraft }
  | { kind: "adjust"; id: string; draft: CountDraft }
  | { kind: "withdrawal"; draft: WithdrawalDraft }
  | { kind: "history"; id: string }
  | { kind: "withdrawals" }
  | { kind: "share" }
  | {
      kind: "count";
      stage: "entry" | "review";
      drafts: CountDraftMap;
      query: string;
      counts: CountResult[] | null;
      stale?: boolean;
    }
  | { kind: "transfer"; draft: TransferDraft }
  | {
      kind: "refill";
      stage: "entry" | "review";
      drafts: RefillDraftMap;
      query: string;
      /** Exactly the rows previewed; the confirmation sends these. */
      rows: RefillRow[] | null;
      preview: OperationResult | null;
      sourcesBefore: Record<string, string | null>;
      stale?: boolean;
    }
  | { kind: "links"; draft: LinkDraft }
  | { kind: "receipt"; draft: ReceiptDraft }
  | { kind: "fridge"; id: string }
  | { kind: "pending" }
  | {
      kind: "correction";
      id: string;
      observation: StockObservation;
      draft: CorrectionDraft;
    };
const SAVED_NOT_REFRESHED =
  "La operación quedó registrada, pero no pudimos actualizar el saldo. Actualiza el inventario antes de seguir.";
const STORAGE_KEY = (uid: string) => `deriva:salon-stock:pending:${uid}`;
export function SalonWorkspace({
  accountId = "",
  accountEmail = "",
  api = salonAPI,
  initialSnapshot = null,
  initialLocation = "storage",
  initialPanel = null,
  initialOperations = null,
  onBlockingChange,
  onReauthenticate,
}: {
  accountId?: string;
  accountEmail?: string;
  api?: SalonAPI;
  initialSnapshot?: Snapshot | null;
  initialLocation?: Location;
  initialPanel?: SalonPanel | null;
  initialOperations?: OperationsSnapshot | null;
  onBlockingChange?: (blocked: boolean) => void;
  onReauthenticate?: () => void;
}) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(initialSnapshot),
    [load, setLoad] = useState<"loading" | "ready" | "error">(
      initialSnapshot ? "ready" : "loading",
    ),
    [loadError, setLoadError] = useState(""),
    [location, setLocation] = useState<Location>(initialLocation),
    [category, setCategory] = useState("all"),
    [query, setQuery] = useState(""),
    [panel, setPanel] = useState<SalonPanel | null>(initialPanel),
    [busy, setBusy] = useState(false),
    [pending, setPending] = useState<PendingMutation | null>(null),
    [fieldError, setFieldError] = useState(""),
    [notice, setNotice] = useState(""),
    [reauthNeeded, setReauthNeeded] = useState(false),
    [recoveryIssue, setRecoveryIssue] = useState(""),
    [conflictItem, setConflictItem] = useState<SalonItem | null>(null),
    [operations, setOperations] = useState<OperationsSnapshot | null>(
      initialOperations,
    );
  const [itemHistory, setItemHistory] = useState<ItemHistoryPage | null>(null),
    [withdrawals, setWithdrawals] = useState<WithdrawalPage | null>(null),
    [historyBusy, setHistoryBusy] = useState(false),
    [historyLocation, setHistoryLocation] = useState<
      WithdrawalLocation | "all"
    >("all"),
    [historyTaker, setHistoryTaker] = useState(""),
    [share, setShare] = useState<Snapshot | null>(null),
    [shareBusy, setShareBusy] = useState(false),
    [copied, setCopied] = useState(false);
  const mounted = useRef(true),
    generation = useRef(0),
    /** A save closed on its own answer and the inventory has not been read since. */
    refreshDue = useRef(false),
    /** The inventory read in progress, cancelled as soon as its answer can no longer be used. */
    reading = useRef<AbortController | null>(null),
    busyRef = useRef(false),
    pendingRef = useRef<PendingMutation | null>(null),
    panelRef = useRef<HTMLElement | null>(null),
    returnFocus = useRef<HTMLElement | null>(null);
  const items = snapshot?.items ?? [];
  const selected =
    panel && "id" in panel ? items.find((i) => i.id === panel.id) : undefined;
  const scoped = useMemo(
    () => items.filter((i) => i.location === location),
    [items, location],
  );
  const visible = useMemo(
    () =>
      scoped.filter(
        (i) =>
          (category === "all" || i.category === category) &&
          normalizeName(i.name).includes(normalizeName(query)),
      ),
    [scoped, category, query],
  );
  const categories = useMemo(
    () =>
      Array.from(
        new Map(scoped.map((i) => [i.category, i.category_label])).entries(),
      ),
    [scoped],
  );
  const locked = busy || pending !== null || !!recoveryIssue;
  const readOnly = load !== "ready" || locked;
  /** Operations are additive: an older backend (404) or a legacy API keeps the legacy views. */
  const readOperations = useCallback(async (signal?: AbortSignal) => {
    if (!api.snapshot) return null;
    try {
      return await api.snapshot(signal);
    } catch (error) {
      if (
        error instanceof SalonRequestError &&
        (error.status === 401 || error.status === 403)
      )
        throw error;
      return null;
    }
  }, [api]);
  const refresh = useCallback(async () => {
    const run = ++generation.current;
    reading.current?.abort();
    reading.current = new AbortController();
    const { signal } = reading.current;
    try {
      const [next, ops] = await Promise.all([
        api.list(signal),
        readOperations(signal),
      ]);
      if (!mounted.current || run !== generation.current) return;
      refreshDue.current = false;
      setSnapshot(next);
      setOperations(ops);
      setLoad("ready");
      setLoadError("");
    } catch (error) {
      if (!mounted.current || run !== generation.current) return;
      if (
        error instanceof SalonRequestError &&
        (error.status === 401 || error.status === 403)
      ) {
        setSnapshot(null);
        setReauthNeeded(true);
      }
      setLoad("error");
      setLoadError(
        refreshDue.current ? SAVED_NOT_REFRESHED : requestMessage(error),
      );
      refreshDue.current = false;
    }
  }, [api, readOperations]);
  useEffect(() => {
    mounted.current = true;
    if (!initialSnapshot) void refresh();
    return () => {
      mounted.current = false;
      generation.current++;
    };
  }, [initialSnapshot, refresh]);
  // Opening a panel cancels the refresh, so balances never change under a form; closing it reads again.
  useEffect(() => {
    if (!panel && refreshDue.current) void refresh();
  }, [panel, refresh]);
  useEffect(() => {
    if (!accountId) return;
    let saved: PendingMutation | null = null;
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem(STORAGE_KEY(accountId));
      saved = readPending(sessionStorage, accountId);
    } catch {
      /* Writes will be refused if safe persistence is unavailable. */
    }
    if (!saved) {
      if (raw)
        setRecoveryIssue(
          "Hay un registro local pendiente que no pudimos validar. No lo reintentaremos ni crearemos otra operación. Pide a un encargado que lo revise.",
        );
      return;
    }
    pendingRef.current = saved;
    setPending(saved);
    if (saved.kind === "create") {
      setLocation(saved.payload.location);
      setPanel({
        kind: "create",
        draft: {
          name: saved.payload.name,
          location: saved.payload.location,
          category: saved.payload.category,
          categoryLabel: saved.payload.category_label,
          unit: saved.payload.unit ?? "",
          packageNote: saved.payload.package_note,
          quantity: saved.payload.quantity ?? "",
          productFrom: "",
        },
      });
    } else if (saved.kind === "adjust") {
      setPanel({
        kind: "adjust",
        id: saved.id,
        draft: {
          mode: saved.payload.mode,
          amount: saved.payload.amount,
          reason: saved.payload.reason,
        },
      });
    } else if (saved.kind === "count") {
      setLocation("fridge");
      setPanel({
        kind: "count",
        stage: "review",
        drafts: Object.fromEntries(
          saved.payload.rows.map((r) => [r.item_id, r.quantity]),
        ),
        query: "",
        counts: null,
      });
    } else if (saved.kind === "refill") {
      setLocation("fridge");
      setPanel({
        kind: "refill",
        stage: "entry",
        drafts: Object.fromEntries(
          saved.payload.rows.map((r) => [
            r.destination_item_id,
            { before: r.before_quantity, quantity: isCountOnly(r) ? "" : r.quantity },
          ]),
        ),
        query: "",
        rows: null,
        preview: null,
        sourcesBefore: {},
      });
    } else if (saved.kind === "transfer") {
      setPanel({
        kind: "transfer",
        draft: {
          sourceId: saved.payload.source_item_id,
          destinationId: saved.payload.destination_item_id,
          quantity: saved.payload.quantity,
        },
      });
    } else if (
      saved.kind === "receipt" ||
      saved.kind === "correction" ||
      saved.kind === "link"
    ) {
      setPanel({ kind: "pending" });
    } else {
      setLocation(saved.payload.location);
      setPanel({
        kind: "withdrawal",
        draft: {
          location: saved.payload.location,
          itemId: saved.payload.item_id,
          query: "",
          taker: saved.payload.taker,
          amount: saved.payload.amount,
          reason: saved.payload.reason,
        },
      });
    }
    setFieldError(
      "Hay un cambio sin confirmar de esta cuenta. Reintenta exactamente la misma operación.",
    );
  }, [accountId]);
  useEffect(() => {
    const unresolved = pending !== null || busy;
    onBlockingChange?.(unresolved || panel !== null);
    const leave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    if (unresolved) window.addEventListener("beforeunload", leave);
    return () => {
      window.removeEventListener("beforeunload", leave);
      onBlockingChange?.(false);
    };
  }, [pending, busy, panel, onBlockingChange]);
  useEffect(() => {
    if (panel) panelRef.current?.querySelector<HTMLElement>("h2")?.focus();
    else returnFocus.current?.focus();
  }, [panel?.kind]);
  // Entering or leaving review swaps the whole sheet: start it at the top so the
  // heading and first row are visible even when submitted from the bottom of a long list.
  const stage = panel && "stage" in panel ? panel.stage : null;
  useEffect(() => {
    if (!stage) return;
    const sheet = panelRef.current;
    if (!sheet) return;
    sheet.scrollTop = 0;
    sheet.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  }, [stage]);
  function open(next: SalonPanel) {
    if (locked) return;
    if (!panel) returnFocus.current = document.activeElement as HTMLElement;
    generation.current++;
    reading.current?.abort();
    setFieldError("");
    setConflictItem(null);
    setNotice("");
    setReauthNeeded(false);
    setPanel(next);
  }
  function close() {
    if (busyRef.current || pendingRef.current) return;
    generation.current++;
    setPanel(null);
    setFieldError("");
    setConflictItem(null);
  }
  function chooseLocation(next: Location) {
    if (locked) return;
    setLocation(next);
    setCategory("all");
    setQuery("");
  }
  function locationKeys(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % LOCATIONS.length;
    else if (event.key === "ArrowLeft")
      next = (index + LOCATIONS.length - 1) % LOCATIONS.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = LOCATIONS.length - 1;
    else return;
    event.preventDefault();
    chooseLocation(LOCATIONS[next].id);
    document.getElementById(`salon-tab-${LOCATIONS[next].id}`)?.focus();
  }
  function openCount(item: SalonItem) {
    open({
      kind: "adjust",
      id: item.id,
      draft: {
        mode:
          item.location === "fridge" || item.quantity === null ? "set" : "add",
        amount: "",
        reason: "",
      },
    });
  }
  function openCreate() {
    const id = category === "all" ? "otros" : category;
    open({
      kind: "create",
      draft: {
        location,
        name: "",
        category: id,
        categoryLabel: categories.find((c) => c[0] === id)?.[1] ?? "Otros",
        unit: "",
        packageNote: "",
        quantity: "",
        productFrom: "",
      },
    });
  }
  function openWithdrawal() {
    if (location === "fridge") return;
    open({
      kind: "withdrawal",
      draft: {
        location,
        itemId: "",
        query: "",
        taker: "",
        amount: "",
        reason: "",
      },
    });
  }
  function install(item: SalonItem) {
    setSnapshot((s) =>
      s
        ? {
            ...s,
            items: s.items.some((i) => i.id === item.id)
              ? s.items.map((i) => (i.id === item.id ? item : i))
              : [...s.items, item],
          }
        : s,
    );
  }
  function clearConfirmed() {
    if (accountId)
      try {
        clearPending(sessionStorage, accountId);
      } catch {
        /* Replaying a confirmed operation remains idempotent. */
      }
    pendingRef.current = null;
    setPending(null);
  }
  type Dispatched = { items: SalonItem[]; result: OperationResult | null };
  async function dispatch(change: PendingMutation): Promise<Dispatched> {
    const need = <T,>(fn: T | undefined): T => {
      if (!fn) throw new SalonRequestError(404, "operations_unavailable", null, false);
      return fn;
    };
    switch (change.kind) {
      case "create":
        return { items: [(await api.create(change.payload)).item], result: null };
      case "adjust":
        return {
          items: [(await api.adjust(change.id, change.payload)).item],
          result: null,
        };
      case "withdrawal":
        return { items: [(await api.withdraw(change.payload)).item], result: null };
      default: {
        const r =
          change.kind === "count"
            ? await need(api.count)(change.payload)
            : change.kind === "correction"
              ? await need(api.correct)(change.payload)
              : change.kind === "refill"
                ? await need(api.refill)(change.payload)
              : change.kind === "transfer"
                ? await need(api.transfer)(change.payload)
                : change.kind === "receipt"
                  ? await need(api.receipt)(change.payload)
                  : await need(api.link)(change.payload);
        return { items: confirmedItems(change.kind, r), result: r };
      }
    }
  }
  function successNotice(change: PendingMutation, d: Dispatched): string {
    const first = d.items[0];
    const replay = d.result?.replayed
      ? " Ya estaba guardado; no se creó otro registro."
      : "";
    switch (change.kind) {
      case "withdrawal":
        return `Retiro registrado: ${change.payload.taker} · ${first?.name ?? ""}.`;
      case "count": {
        const counts = d.result?.counts ?? [];
        const diff = counts.filter((c) => c.status === "discrepancy").length;
        return `Conteo guardado: ${counts.length} ${counts.length === 1 ? "artículo" : "artículos"}${diff ? ` · ${diff} con diferencia marcada` : ""}.${replay}`;
      }
      case "refill": {
        const counts = d.result?.counts ?? [];
        const n = change.payload.rows.length;
        const moved = change.payload.rows.filter((r) => !isCountOnly(r)).length;
        const diff = counts.filter((c) => c.status === "discrepancy").length;
        const what = moved
          ? `${n} ${n === 1 ? "producto contado" : "productos contados"} · ${moved} ${moved === 1 ? "repuesto" : "repuestos"} desde Bodega`
          : `${n} ${n === 1 ? "producto" : "productos"} · sin reposición`;
        return `Conteo guardado: ${what}${diff ? ` · ${diff} con diferencia marcada` : ""}.${replay}`;
      }
      case "transfer":
        return `Reposición registrada: ${first?.name ?? ""} · ${formatAmount(change.payload.quantity)}.${replay}`;
      case "receipt":
        return `Ingreso de proveedor registrado: ${first?.name ?? ""} · ${formatAmount(change.payload.quantity)}.${replay}`;
      case "correction":
        return `Conteo corregido: ${first?.name ?? ""}.${replay}`;
      default:
        return `${first?.name ?? "Artículo"}: cambio guardado.`;
    }
  }
  async function mutate(change: PendingMutation) {
    if (busyRef.current || recoveryIssue) return;
    const previouslyUnconfirmed = pendingRef.current !== null;
    if (accountId)
      try {
        writePending(sessionStorage, accountId, change);
      } catch {
        setFieldError(
          "No pudimos conservar esta operación para reintentos. Habilita el almacenamiento de la pestaña antes de guardar.",
        );
        return;
      }
    generation.current++;
    reading.current?.abort();
    pendingRef.current = change;
    setPending(change);
    busyRef.current = true;
    setBusy(true);
    setFieldError("");
    setReauthNeeded(false);
    try {
      const result = await dispatch(change);
      if (!mounted.current) return;
      const repeated =
        previouslyUnconfirmed || result.result?.replayed === true;
      if (snapshot && confirmsCurrentItems(change, result.items, repeated)) {
        result.items.forEach(install);
        refreshDue.current = true;
      } else {
        try {
          const [latest, ops] = await Promise.all([
            api.list(),
            readOperations(),
          ]);
          if (!mounted.current) return;
          setSnapshot(latest);
          setOperations(ops);
          setLoad("ready");
          setLoadError("");
        } catch (error) {
          if (!mounted.current) return;
          if (
            error instanceof SalonRequestError &&
            (error.status === 401 || error.status === 403)
          ) {
            setSnapshot(null);
            setReauthNeeded(true);
          } else result.items.forEach(install);
          setLoad("error");
          setLoadError(SAVED_NOT_REFRESHED);
        }
        refreshDue.current = false;
      }
      clearConfirmed();
      if (change.kind === "link") {
        setPanel((p) =>
          p?.kind === "transfer" || p?.kind === "refill"
            ? p
            : p?.kind === "links"
              ? { kind: "links", draft: { destinationId: "", sourceId: "", query: "" } }
              : null,
        );
        setNotice("Vínculo confirmado. Ya puedes reponer este artículo.");
      } else {
        setPanel(null);
        setNotice(successNotice(change, result));
      }
    } catch (error) {
      if (!mounted.current) return;
      const recovery = recoveryDecision(
        previouslyUnconfirmed,
        error instanceof SalonRequestError
          ? {
              status: error.status,
              code: error.code,
              ambiguous: error.ambiguous,
              validItem: error.item !== null || error.items.length > 0,
            }
          : { status: null, ambiguous: true },
      );
      setReauthNeeded(recovery.reauthenticate);
      if (!recovery.keepRequest) {
        clearConfirmed();
        if (error instanceof SalonRequestError && error.item) {
          install(error.item);
          setConflictItem(error.item);
        }
        if (error instanceof SalonRequestError && error.items.length) {
          error.items.forEach(install);
          if (change.kind === "count")
            setPanel((p) =>
              p?.kind === "count" ? { ...p, counts: null, stale: true } : p,
            );
          if (change.kind === "refill")
            setPanel((p) =>
              p?.kind === "refill"
                ? { ...p, stage: "entry", rows: null, preview: null, stale: true }
                : p,
            );
        }
      }
      setFieldError(requestMessage(error));
    } finally {
      busyRef.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  function submitCreate(event: FormEvent) {
    event.preventDefault();
    if (panel?.kind !== "create" || readOnly) return;
    const draft = panel.draft;
    if (!draft.name.trim()) {
      setFieldError("Escribe el nombre del artículo.");
      return;
    }
    const existing = items.find(
      (i) =>
        i.location === draft.location &&
        normalizeName(i.name) === normalizeName(draft.name),
    );
    if (existing) {
      setConflictItem(existing);
      setFieldError("Ya existe en esta ubicación. Usa el registro existente.");
      return;
    }
    const amount = draft.quantity.trim() ? parseQuantity(draft.quantity) : null;
    if (draft.quantity.trim() && amount === null) {
      setFieldError("Usa una cantidad desde cero con hasta tres decimales.");
      return;
    }
    const shared = draft.productFrom
      ? items.find((i) => i.id === draft.productFrom && i.product_id)
      : undefined;
    if (draft.productFrom && !shared) {
      setFieldError("El producto elegido ya no está disponible. Vuelve a elegirlo.");
      return;
    }
    if (shared) {
      if (!(compatibleLocations(shared.location) as readonly string[]).includes(draft.location)) {
        setFieldError("Un producto se comparte solo entre Bodega y Refrigerador, o Bodega y Limpieza.");
        return;
      }
      const dup = productInLocation(items, shared.product_id!, draft.location);
      if (dup) {
        setConflictItem(dup);
        setFieldError("Este producto ya existe en esta ubicación. Usa el registro existente.");
        return;
      }
    }
    void mutate({
      kind: "create",
      payload: {
        // A shared product copies name, unit and presentation exactly.
        name: shared ? shared.name : draft.name.trim(),
        location: draft.location,
        category: draft.category.trim() || "otros",
        category_label: draft.categoryLabel.trim() || "Otros",
        unit: shared ? shared.unit : draft.unit.trim() || null,
        package_note: shared ? shared.package_note : draft.packageNote.trim(),
        quantity: amount,
        request_id: crypto.randomUUID(),
        ...(shared ? { product_id: shared.product_id } : {}),
      },
    });
  }
  function submitCount(event: FormEvent) {
    event.preventDefault();
    if (panel?.kind !== "adjust" || !selected || readOnly) return;
    const draft = panel.draft,
      amount = parseQuantity(draft.amount);
    if (
      amount === null ||
      previewCount(selected.quantity, draft.mode, amount) === null ||
      (selected.location !== "fridge" && draft.mode === "subtract")
    ) {
      setFieldError(
        "Revisa la cantidad y la operación. El saldo no puede quedar bajo cero.",
      );
      return;
    }
    if (
      selected.location !== "fridge" &&
      draft.mode === "set" &&
      !draft.reason.trim()
    ) {
      setFieldError("Escribe el motivo de la corrección de conteo.");
      return;
    }
    void mutate({
      kind: "adjust",
      id: selected.id,
      payload: {
        mode: draft.mode,
        amount,
        reason: draft.reason.trim(),
        expected_revision: selected.revision,
        request_id: crypto.randomUUID(),
      },
    });
  }
  function submitWithdrawal(event: FormEvent) {
    event.preventDefault();
    if (panel?.kind !== "withdrawal" || !snapshot || readOnly) return;
    const draft = panel.draft;
    const checked = prepareWithdrawal({
      items,
      location: draft.location,
      itemId: draft.itemId,
      taker: draft.taker,
      amount: draft.amount,
      takers: snapshot.withdrawal_takers,
    });
    if (!checked) {
      setFieldError(
        "Selecciona ubicación, persona y un artículo existente; usa una cantidad positiva que alcance con el saldo guardado.",
      );
      return;
    }
    void mutate({
      kind: "withdrawal",
      payload: {
        location: draft.location,
        item_id: checked.item.id,
        taker: draft.taker,
        amount: checked.amount,
        expected_revision: checked.item.revision,
        request_id: crypto.randomUUID(),
        reason: draft.reason.trim(),
      },
    });
  }
  /* ── Operations (fridge count, refill, receipt, correction, link) ── */
  /* The standalone fridge count is retired; its panel stays only to finish a saved pending count. */
  async function reviewCount(event?: FormEvent) {
    event?.preventDefault();
    if (panel?.kind !== "count" || readOnly || !api.previewCount) return;
    const { rows, invalid } = buildCountRows(panel.drafts, items);
    if (invalid.length || rows.length === 0) {
      setFieldError("Revisa las cantidades: números desde 0 con hasta tres decimales.");
      return;
    }
    const run = ++generation.current;
    busyRef.current = true;
    setBusy(true);
    setFieldError("");
    try {
      const preview = await api.previewCount({
        request_id: crypto.randomUUID(),
        rows,
      });
      if (!mounted.current || run !== generation.current) return;
      setPanel((p) =>
        p?.kind === "count"
          ? { ...p, stage: "review", counts: preview.counts, stale: false }
          : p,
      );
    } catch (error) {
      if (!mounted.current || run !== generation.current) return;
      if (error instanceof SalonRequestError && error.items.length)
        error.items.forEach(install);
      setReauthNeeded(
        error instanceof SalonRequestError &&
          (error.status === 401 || error.status === 403),
      );
      setFieldError(requestMessage(error));
    } finally {
      busyRef.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  function saveCount() {
    if (panel?.kind !== "count" || readOnly || !panel.counts) return;
    const { rows } = buildCountRows(panel.drafts, items);
    if (!rows.length) return;
    void mutate({ kind: "count", payload: { request_id: crypto.randomUUID(), rows } });
  }
  function openRefill() {
    if (locked) return;
    setLocation("fridge");
    open({
      kind: "refill",
      stage: "entry",
      drafts: {},
      query: "",
      rows: null,
      preview: null,
      sourcesBefore: {},
    });
  }
  async function reviewRefill(event?: FormEvent) {
    event?.preventDefault();
    if (panel?.kind !== "refill" || readOnly || !operations || !api.previewRefill)
      return;
    const lines = refillLines(items, operations.links);
    const { rows, issues, overLimit } = buildRefillRows(panel.drafts, lines);
    if (issues.length || overLimit || rows.length === 0) {
      setFieldError("Revisa los productos marcados antes de seguir.");
      return;
    }
    const sourcesBefore = Object.fromEntries(
      lines.flatMap((l) => (l.source ? [[l.source.id, l.source.quantity]] : [])),
    );
    const run = ++generation.current;
    busyRef.current = true;
    setBusy(true);
    setFieldError("");
    try {
      const preview = await api.previewRefill({
        request_id: crypto.randomUUID(),
        rows,
      });
      if (!mounted.current || run !== generation.current) return;
      setPanel((p) =>
        p?.kind === "refill"
          ? { ...p, stage: "review", rows, preview, sourcesBefore, stale: false }
          : p,
      );
    } catch (error) {
      if (!mounted.current || run !== generation.current) return;
      if (error instanceof SalonRequestError && error.items.length)
        error.items.forEach(install);
      setReauthNeeded(
        error instanceof SalonRequestError &&
          (error.status === 401 || error.status === 403),
      );
      setFieldError(requestMessage(error));
    } finally {
      busyRef.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  function confirmRefill() {
    if (panel?.kind !== "refill" || readOnly || !panel.rows || !panel.preview)
      return;
    void mutate({
      kind: "refill",
      payload: { request_id: crypto.randomUUID(), rows: panel.rows },
    });
  }
  function openLinks() {
    open({ kind: "links", draft: { destinationId: "", sourceId: "", query: "" } });
  }
  function openTransfer() {
    open({ kind: "transfer", draft: { sourceId: "", destinationId: "", quantity: "" } });
  }
  function transferPair(draft: TransferDraft) {
    const source = items.find((i) => i.id === draft.sourceId);
    if (!source || !operations) return null;
    const destinations = linkedDestinations(source, items, operations.links).filter(
      (d) => d.location === "cleaning",
    );
    const destination =
      destinations.length === 1
        ? destinations[0]
        : destinations.find((i) => i.id === draft.destinationId);
    return destination ? { source, destination } : null;
  }
  function submitTransfer(event: FormEvent) {
    event.preventDefault();
    if (panel?.kind !== "transfer" || readOnly) return;
    const pair = transferPair(panel.draft);
    const check = pair && checkTransfer(pair.source, pair.destination, panel.draft.quantity);
    if (!pair || !check || !check.ok) {
      setFieldError("Revisa el artículo, el destino vinculado y la cantidad.");
      return;
    }
    void mutate({
      kind: "transfer",
      payload: {
        request_id: crypto.randomUUID(),
        source_item_id: pair.source.id,
        destination_item_id: pair.destination.id,
        quantity: check.quantity,
        expected_source_revision: pair.source.revision,
        expected_destination_revision: pair.destination.revision,
      },
    });
  }
  function confirmLink(source: SalonItem, destination: SalonItem) {
    if (readOnly || !operations?.can_confirm_links) return;
    void mutate({
      kind: "link",
      payload: {
        request_id: crypto.randomUUID(),
        source_item_id: source.id,
        destination_item_id: destination.id,
      },
    });
  }
  function openReceipt() {
    open({
      kind: "receipt",
      draft: {
        location: location === "cleaning" ? "cleaning" : "storage",
        itemId: "",
        quantity: "",
        reference: "",
      },
    });
  }
  function submitReceipt(event: FormEvent) {
    event.preventDefault();
    if (panel?.kind !== "receipt" || readOnly) return;
    const item = items.find(
      (i) => i.id === panel.draft.itemId && i.location === panel.draft.location,
    );
    const q = parseQuantity(panel.draft.quantity);
    if (!item || q === null || q === "0") {
      setFieldError("Elige el artículo y una cantidad mayor que 0.");
      return;
    }
    void mutate({
      kind: "receipt",
      payload: {
        request_id: crypto.randomUUID(),
        item_id: item.id,
        quantity: q,
        expected_revision: item.revision,
        document_reference: panel.draft.reference.trim(),
      },
    });
  }
  function openFridge(item: SalonItem) {
    open({ kind: "fridge", id: item.id });
  }
  function openCorrection(item: SalonItem, observation: StockObservation) {
    open({
      kind: "correction",
      id: item.id,
      observation,
      draft: { quantity: "", reason: "" },
    });
  }
  function submitCorrection(event: FormEvent) {
    event.preventDefault();
    if (panel?.kind !== "correction" || !selected || readOnly) return;
    const q = parseQuantity(panel.draft.quantity);
    if (q === null || !panel.draft.reason.trim()) {
      setFieldError("Escribe la cantidad correcta y el motivo.");
      return;
    }
    void mutate({
      kind: "correction",
      payload: {
        request_id: crypto.randomUUID(),
        observation_id: panel.observation.id,
        quantity: q,
        expected_revision: selected.revision,
        reason: panel.draft.reason.trim(),
      },
    });
  }
  async function loadHistory(id: string, before?: number) {
    const run = ++generation.current;
    setHistoryBusy(true);
    setFieldError("");
    try {
      const page = await api.history(id, before);
      if (!mounted.current || run !== generation.current) return;
      setItemHistory((old) =>
        before && old
          ? { ...page, entries: [...old.entries, ...page.entries] }
          : page,
      );
    } catch (error) {
      if (mounted.current && run === generation.current)
        setFieldError(requestMessage(error));
    } finally {
      if (mounted.current && run === generation.current) setHistoryBusy(false);
    }
  }
  function openHistory(item: SalonItem) {
    open({ kind: "history", id: item.id });
    setItemHistory(null);
    void loadHistory(item.id);
  }
  async function loadWithdrawals(
    nextLocation: WithdrawalLocation | "all" = historyLocation,
    nextTaker = historyTaker,
    before?: number,
  ) {
    const run = ++generation.current;
    setHistoryBusy(true);
    setFieldError("");
    if (!before) setWithdrawals(null);
    try {
      const page = await api.withdrawals({
        location: nextLocation === "all" ? undefined : nextLocation,
        taker: nextTaker || undefined,
        before,
      });
      if (!mounted.current || run !== generation.current) return;
      setWithdrawals((old) =>
        before && old
          ? { ...page, entries: [...old.entries, ...page.entries] }
          : page,
      );
    } catch (error) {
      if (mounted.current && run === generation.current)
        setFieldError(requestMessage(error));
    } finally {
      if (mounted.current && run === generation.current) setHistoryBusy(false);
    }
  }
  function openWithdrawals() {
    open({ kind: "withdrawals" });
    setHistoryLocation("all");
    setHistoryTaker("");
    void loadWithdrawals("all", "");
  }
  async function refreshShare() {
    const run = ++generation.current;
    setShare(null);
    setShareBusy(true);
    setCopied(false);
    setFieldError("");
    try {
      const next = await api.list();
      if (!mounted.current || run !== generation.current) return;
      setShare(next);
      setSnapshot(next);
      setLoad("ready");
      setLoadError("");
    } catch (error) {
      if (mounted.current && run === generation.current)
        setFieldError(requestMessage(error));
    } finally {
      if (mounted.current && run === generation.current) setShareBusy(false);
    }
  }
  function openShare() {
    open({ kind: "share" });
    void refreshShare();
  }
  async function copyShare() {
    if (!share) return;
    try {
      await navigator.clipboard.writeText(formatShare(share));
      setCopied(true);
    } catch {
      setFieldError(
        "No pudimos copiar el mensaje. Selecciónalo y cópialo manualmente.",
      );
    }
  }
  function dialogKeys(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
    if (event.key === "Tab") {
      const controls = panelRef.current?.querySelectorAll<HTMLElement>(
        'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"]',
      );
      if (!controls?.length) return;
      const first = controls[0],
        last = controls[controls.length - 1];
      if (
        event.shiftKey &&
        (document.activeElement === first ||
          document.activeElement?.id === "salon-dialog-title")
      ) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }
  const observationSummary = new Set(
    scoped.map((i) => formatObservation(i.observation)),
  );
  const title =
    panel?.kind === "create"
      ? "Añadir artículo"
      : panel?.kind === "withdrawal"
        ? "Registrar retiro"
        : panel?.kind === "history"
          ? "Historial del artículo"
          : panel?.kind === "withdrawals"
            ? "Retiros registrados"
            : panel?.kind === "share"
              ? "Compartir stock"
              : panel?.kind === "count"
                ? panel.stage === "review"
                  ? "Revisar conteo"
                  : "Contar refrigerador"
                : panel?.kind === "refill"
                  ? panel.stage === "review"
                    ? "Revisar conteo y reposición"
                    : "Contar y reponer"
                : panel?.kind === "links"
                  ? "Vínculos pendientes"
                : panel?.kind === "transfer"
                  ? "Reponer Limpieza desde Bodega"
                  : panel?.kind === "receipt"
                    ? "Ingreso de proveedor"
                    : panel?.kind === "correction"
                      ? "Corregir conteo"
                      : panel?.kind === "pending"
                        ? "Operación pendiente"
                        : (selected?.name ?? "Conteo de stock");
  const fridgeOps = operations !== null && location === "fridge";
  const exceptions = useMemo(
    () => (operations ? linkExceptions(items, operations.links) : []),
    [operations, items],
  );
  const lastCount = useMemo(
    () => (operations ? latestObservations(operations.observations) : null),
    [operations],
  );
  const fullScreen =
    panel?.kind === "count" ||
    panel?.kind === "transfer" ||
    panel?.kind === "refill" ||
    panel?.kind === "links" ||
    panel?.kind === "receipt" ||
    panel?.kind === "correction";
  return (
    <>
      <main className="salon-main" inert={panel !== null}>
        <div className="salon-heading">
          <div>
            <p className="salon-kicker">Inventario</p>
            <h1>Stock Salón</h1>
            <p>Refrigerador, bodega y artículos de limpieza.</p>
          </div>
          {accountEmail && (
            <small className="salon-account">{accountEmail}</small>
          )}
        </div>
        <div className="salon-actions">
          {operations && location !== "cleaning" && (
            <button
              className={`stock-button${fridgeOps ? "" : " stock-button--outline"}`}
              disabled={!snapshot || readOnly}
              onClick={openRefill}
            >
              {fridgeOps ? "Contar y reponer" : "Contar y reponer refrigerador"}
            </button>
          )}
          {operations && location !== "fridge" && (
            <button
              className="stock-button stock-button--outline"
              disabled={!snapshot || readOnly}
              onClick={openReceipt}
            >
              Ingreso de proveedor
            </button>
          )}
          {operations && location === "storage" && (
            <button
              className="stock-button stock-button--outline"
              disabled={!snapshot || readOnly}
              onClick={openTransfer}
            >
              Reponer Limpieza
            </button>
          )}
          {operations?.can_confirm_links && exceptions.length > 0 && (
            <button
              className="stock-button stock-button--outline"
              disabled={!snapshot || readOnly}
              onClick={openLinks}
            >
              Vínculos pendientes ({exceptions.length})
            </button>
          )}
          {location !== "fridge" && (
            <button
              id="salon-withdraw-trigger"
              className="stock-button"
              disabled={!snapshot || readOnly}
              onClick={openWithdrawal}
            >
              Registrar retiro
            </button>
          )}
          <button
            className="stock-button stock-button--outline"
            disabled={!snapshot || readOnly}
            onClick={openCreate}
          >
            Añadir artículo
          </button>
          <button
            className="stock-button stock-button--outline"
            disabled={!snapshot || readOnly}
            onClick={openShare}
          >
            Compartir stock
          </button>
          <button
            className="stock-button stock-button--outline"
            disabled={!snapshot || locked}
            onClick={openWithdrawals}
          >
            Retiros
          </button>
        </div>
        <div
          className="salon-tabs"
          role="tablist"
          aria-label="Ubicación del inventario"
        >
          {LOCATIONS.map((loc, index) => (
            <button
              id={`salon-tab-${loc.id}`}
              key={loc.id}
              role="tab"
              aria-selected={location === loc.id}
              aria-controls="salon-location-panel"
              tabIndex={location === loc.id ? 0 : -1}
              onKeyDown={(event) => locationKeys(event, index)}
              onClick={() => chooseLocation(loc.id)}
            >
              {loc.label}
              <span>{items.filter((i) => i.location === loc.id).length}</span>
            </button>
          ))}
        </div>
        {notice && (
          <p className="salon-success" role="status">
            {notice}
          </p>
        )}
        {loadError && (
          <div className="salon-alert" role="alert">
            <strong>
              {snapshot
                ? "El inventario está sin actualizar. No se puede guardar."
                : "No pudimos cargar el inventario."}
            </strong>
            <p>{loadError}</p>
            <button
              className="stock-button stock-button--outline"
              onClick={() => void refresh()}
            >
              Volver a intentar
            </button>
            {reauthNeeded && onReauthenticate && (
              <button className="stock-text-button" onClick={onReauthenticate}>
                Volver a iniciar sesión
              </button>
            )}
          </div>
        )}
        {recoveryIssue && (
          <div className="salon-alert" role="alert">
            <strong>Operación pendiente por revisar</strong>
            <p>{recoveryIssue}</p>
            {onReauthenticate && (
              <button className="stock-text-button" onClick={onReauthenticate}>
                Cambiar de cuenta
              </button>
            )}
          </div>
        )}
        <section
          id="salon-location-panel"
          role="tabpanel"
          aria-labelledby={`salon-tab-${location}`}
        >
          {load === "loading" && <p role="status">Cargando inventario…</p>}
          {snapshot && (
            <>
              <div className="salon-location-meta">
                <strong>
                  {locationLabel(location)} · {scoped.length} artículos
                </strong>
                <p>
                  Conteo físico:{" "}
                  {observationSummary.size === 1
                    ? formatObservation(scoped[0].observation)
                    : scoped.length
                      ? "distintas fechas, indicadas por artículo"
                      : "sin registros"}
                </p>
                {location === "fridge" ? (
                  <p>No se registran retiros desde Refrigerador.</p>
                ) : null}
              </div>
              <div className="salon-filters">
                <label htmlFor="salon-search">
                  Buscar en esta ubicación
                  <input
                    id="salon-search"
                    className="salon-input"
                    type="search"
                    value={query}
                    placeholder="Nombre del artículo…"
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
                <label htmlFor="salon-filter-category">
                  Categoría
                  <select
                    id="salon-filter-category"
                    className="salon-input"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    <option value="all">Todas</option>
                    {categories.map(([id, label]) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {visible.length === 0 ? (
                <div className="salon-empty">
                  <h2>
                    {scoped.length
                      ? "No hay coincidencias"
                      : "Aún no hay artículos"}
                  </h2>
                  <p>
                    {scoped.length
                      ? "Prueba otro nombre o categoría."
                      : "Añade un artículo para comenzar."}
                  </p>
                  {scoped.length > 0 && (
                    <button
                      className="stock-text-button"
                      onClick={() => {
                        setQuery("");
                        setCategory("all");
                      }}
                    >
                      Limpiar filtros
                    </button>
                  )}
                </div>
              ) : (
                categories.map(([id, label]) => {
                  const group = visible.filter((i) => i.category === id);
                  return group.length ? (
                    <section
                      className="salon-group"
                      key={id}
                      aria-labelledby={`salon-group-${id}`}
                    >
                      <h2 id={`salon-group-${id}`}>
                        {label}
                        <span>{group.length}</span>
                      </h2>
                      {group.map((item) => (
                        <article className="salon-row" key={item.id}>
                          <div className="salon-row-copy">
                            <h3>{item.name}</h3>
                            <SourceNotes item={item} />
                            {fridgeOps && (
                              <small>
                                {lastCount?.get(item.id)
                                  ? `Contado ${formatMoment(lastCount.get(item.id)!.observed_at)}`
                                  : "Sin conteo de refrigerador"}
                              </small>
                            )}
                            {!fridgeOps && observationSummary.size > 1 && (
                              <small>
                                Conteo físico:{" "}
                                {formatObservation(item.observation)}
                              </small>
                            )}
                          </div>
                          <div
                            className={`salon-row-quantity${item.quantity === "0" ? " is-zero" : ""}`}
                          >
                            <strong>{formatAmount(item.quantity)}</strong>
                            {item.unit && <small>{item.unit}</small>}
                          </div>
                          {fridgeOps ? (
                            <button
                              className="stock-text-button salon-count-action"
                              disabled={readOnly}
                              onClick={() => openFridge(item)}
                              aria-label={`Detalle de ${item.name}`}
                            >
                              Detalle
                            </button>
                          ) : (
                            <button
                              className="stock-text-button salon-count-action"
                              disabled={readOnly}
                              onClick={() => openCount(item)}
                              aria-label={`Conteo de ${item.name}`}
                            >
                              Conteo
                            </button>
                          )}
                        </article>
                      ))}
                    </section>
                  ) : null;
                })
              )}
              <p className="salon-help">
                Las cantidades sin unidad conservan la base del conteo original.
              </p>
            </>
          )}
        </section>
      </main>
      {panel && (
        <>
          <div className="salon-backdrop" aria-hidden="true" />
          <section
            ref={panelRef}
            className={`salon-dialog${panel.kind === "withdrawal" ? " salon-dialog--withdrawal" : ""}${panel.kind === "share" || panel.kind === "withdrawals" ? " salon-dialog--wide" : ""}${fullScreen ? " salon-dialog--task" : ""}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="salon-dialog-title"
            onKeyDown={dialogKeys}
          >
            <header className="salon-dialog-head">
              <div>
                <p className="salon-kicker">Stock Salón</p>
                <h2 id="salon-dialog-title" tabIndex={-1}>
                  {title}
                </h2>
              </div>
              <button
                className="stock-icon-button"
                disabled={busy || pending !== null}
                aria-label="Cerrar"
                onClick={close}
              >
                ×
              </button>
            </header>
            {fieldError && !(pending && !reauthNeeded) && (
              <div className="salon-alert" role="alert">
                <p>{fieldError}</p>
                {conflictItem && panel.kind === "create" && (
                  <button
                    className="stock-text-button"
                    onClick={() => openCount(conflictItem)}
                  >
                    Usar {conflictItem.name}
                  </button>
                )}
                {conflictItem && panel.kind !== "create" && (
                  <p>
                    Saldo actualizado:{" "}
                    <strong>{countLabel(conflictItem)}</strong>. Revisa la
                    cantidad antes de confirmar otra operación.
                  </p>
                )}
                {reauthNeeded && onReauthenticate && (
                  <button
                    className="stock-button stock-button--outline"
                    disabled={busy}
                    onClick={onReauthenticate}
                  >
                    Volver a iniciar sesión
                  </button>
                )}
              </div>
            )}
            {pending && (
              <div className="salon-alert" role="status">
                <strong>
                  {busy ? "Confirmando operación…" : "Operación sin confirmar"}
                </strong>
                <p>
                  Se conservan los mismos datos para evitar registrar el cambio
                  dos veces.
                </p>
                {pending.kind === "withdrawal" && (
                  <p>
                    {pending.payload.taker} ·{" "}
                    {locationLabel(pending.payload.location)} · cantidad{" "}
                    {formatAmount(pending.payload.amount)}
                  </p>
                )}
                <button
                  className="stock-button"
                  disabled={busy}
                  onClick={() => void mutate(pending)}
                >
                  {busy ? "Confirmando…" : "Reintentar la misma operación"}
                </button>
              </div>
            )}
            {panel.kind === "create" && (
              <CreateEditor
                draft={panel.draft}
                items={items}
                locked={readOnly}
                onExisting={openCount}
                onChange={(patch) =>
                  setPanel((p) =>
                    p?.kind === "create"
                      ? { ...p, draft: { ...p.draft, ...patch } }
                      : p,
                  )
                }
                onSubmit={submitCreate}
              />
            )}{" "}
            {panel.kind === "adjust" &&
              (selected ? (
                <CountEditor
                  item={selected}
                  draft={panel.draft}
                  locked={readOnly}
                  onChange={(patch) =>
                    setPanel((p) =>
                      p?.kind === "adjust"
                        ? { ...p, draft: { ...p.draft, ...patch } }
                        : p,
                    )
                  }
                  onSubmit={submitCount}
                  onHistory={() => openHistory(selected)}
                />
              ) : (
                !pending && (
                  <p role="status">
                    El artículo no está disponible. Actualiza el inventario.
                  </p>
                )
              ))}{" "}
            {panel.kind === "withdrawal" && snapshot && (
              <WithdrawalEditor
                draft={panel.draft}
                snapshot={snapshot}
                locked={readOnly}
                onChange={(patch) =>
                  setPanel((p) =>
                    p?.kind === "withdrawal"
                      ? { ...p, draft: { ...p.draft, ...patch } }
                      : p,
                  )
                }
                onSubmit={submitWithdrawal}
              />
            )}{" "}
            {panel.kind === "history" && selected && (
              <>
                <p className="salon-current">
                  {selected.name} · {locationLabel(selected.location)}
                </p>
                {historyBusy && !itemHistory ? (
                  <p role="status">Cargando historial…</p>
                ) : itemHistory ? (
                  <>
                    {itemHistory.entries.length ? (
                      <MovementList entries={itemHistory.entries} />
                    ) : (
                      <p>No hay movimientos registrados.</p>
                    )}
                    {itemHistory.has_more &&
                      itemHistory.next_before_revision && (
                        <button
                          className="stock-button stock-button--outline"
                          disabled={historyBusy}
                          onClick={() =>
                            void loadHistory(
                              selected.id,
                              itemHistory.next_before_revision!,
                            )
                          }
                        >
                          {historyBusy
                            ? "Cargando…"
                            : "Ver movimientos anteriores"}
                        </button>
                      )}
                  </>
                ) : (
                  <button
                    className="stock-button stock-button--outline"
                    onClick={() => void loadHistory(selected.id)}
                  >
                    Reintentar
                  </button>
                )}
              </>
            )}{" "}
            {panel.kind === "withdrawals" && (
              <>
                <div className="salon-history-filters">
                  <label htmlFor="withdraw-history-location">
                    Ubicación
                    <select
                      id="withdraw-history-location"
                      className="salon-input"
                      value={historyLocation}
                      onChange={(e) => {
                        const loc = e.target.value as
                          | WithdrawalLocation
                          | "all";
                        setHistoryLocation(loc);
                        void loadWithdrawals(loc, historyTaker);
                      }}
                    >
                      <option value="all">Todas</option>
                      <option value="storage">Bodega</option>
                      <option value="cleaning">Limpieza</option>
                    </select>
                  </label>
                  <label htmlFor="withdraw-history-taker">
                    Persona
                    <select
                      id="withdraw-history-taker"
                      className="salon-input"
                      value={historyTaker}
                      onChange={(e) => {
                        setHistoryTaker(e.target.value);
                        void loadWithdrawals(historyLocation, e.target.value);
                      }}
                    >
                      <option value="">Todas</option>
                      {snapshot?.withdrawal_takers.map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                </div>
                {historyBusy && !withdrawals ? (
                  <p role="status">Cargando retiros…</p>
                ) : withdrawals ? (
                  <>
                    {withdrawals.entries.length ? (
                      <MovementList entries={withdrawals.entries} />
                    ) : (
                      <div className="salon-empty">
                        <h3>No hay retiros registrados</h3>
                        <p>Los retiros de Bodega y Limpieza aparecerán aquí.</p>
                      </div>
                    )}
                    {withdrawals.has_more &&
                      withdrawals.next_before_sequence && (
                        <button
                          className="stock-button stock-button--outline"
                          disabled={historyBusy}
                          onClick={() =>
                            void loadWithdrawals(
                              historyLocation,
                              historyTaker,
                              withdrawals.next_before_sequence!,
                            )
                          }
                        >
                          {historyBusy ? "Cargando…" : "Ver retiros anteriores"}
                        </button>
                      )}
                  </>
                ) : (
                  <button
                    className="stock-button stock-button--outline"
                    onClick={() => void loadWithdrawals()}
                  >
                    Reintentar
                  </button>
                )}
              </>
            )}{" "}
            {panel.kind === "count" &&
              snapshot &&
              (panel.stage === "entry" || !panel.counts ? (
                <>
                  {panel.stale && (
                    <div className="salon-alert" role="alert">
                      <strong>Cambió mientras contabas</strong>
                      <p>
                        Otro registro actualizó el refrigerador. Tus cantidades
                        se conservan: revisa de nuevo antes de guardar.
                      </p>
                    </div>
                  )}
                  <CountEntry
                    items={items}
                    drafts={panel.drafts}
                    query={panel.query}
                    locked={readOnly}
                    onQuery={(q) =>
                      setPanel((p) => (p?.kind === "count" ? { ...p, query: q } : p))
                    }
                    onChange={(id, value) =>
                      setPanel((p) =>
                        p?.kind === "count"
                          ? { ...p, drafts: { ...p.drafts, [id]: value } }
                          : p,
                      )
                    }
                    onReview={(e) => void reviewCount(e)}
                  />
                </>
              ) : (
                <CountReview
                  counts={panel.counts}
                  locked={readOnly}
                  busy={busy}
                  onBack={() =>
                    setPanel((p) =>
                      p?.kind === "count"
                        ? { ...p, stage: "entry", counts: null }
                        : p,
                    )
                  }
                  onSave={saveCount}
                />
              ))}
            {panel.kind === "refill" &&
              operations &&
              snapshot &&
              (panel.stage === "entry" || !panel.rows || !panel.preview ? (
                <>
                  {panel.stale && (
                    <div className="salon-alert" role="alert">
                      <strong>Cambió mientras contabas</strong>
                      <p>
                        Otro registro actualizó el refrigerador o Bodega. Tus
                        cantidades se conservan: revisa de nuevo antes de
                        confirmar.
                      </p>
                    </div>
                  )}
                  <RefillEditor
                    lines={refillLines(items, operations.links)}
                    drafts={panel.drafts}
                    query={panel.query}
                    locked={readOnly}
                    canConfirmLinks={operations.can_confirm_links}
                    onQuery={(q) =>
                      setPanel((p) => (p?.kind === "refill" ? { ...p, query: q } : p))
                    }
                    onChange={(id, draft) =>
                      setPanel((p) =>
                        p?.kind === "refill"
                          ? { ...p, drafts: { ...p.drafts, [id]: draft } }
                          : p,
                      )
                    }
                    onReview={(e) => void reviewRefill(e)}
                  />
                </>
              ) : (
                <RefillReview
                  rows={panel.rows}
                  counts={panel.preview.counts}
                  items={panel.preview.items}
                  sourcesBefore={new Map(Object.entries(panel.sourcesBefore))}
                  locked={readOnly}
                  busy={busy}
                  onBack={() =>
                    setPanel((p) =>
                      p?.kind === "refill"
                        ? { ...p, stage: "entry", rows: null, preview: null }
                        : p,
                    )
                  }
                  onConfirm={confirmRefill}
                />
              ))}
            {panel.kind === "links" && operations?.can_confirm_links && (
              <LinkExceptions
                exceptions={exceptions}
                items={items}
                links={operations.links}
                draft={panel.draft}
                locked={readOnly}
                onChange={(patch) =>
                  setPanel((p) =>
                    p?.kind === "links" ? { ...p, draft: { ...p.draft, ...patch } } : p,
                  )
                }
                onConfirm={confirmLink}
              />
            )}
            {panel.kind === "transfer" && operations && (
              <TransferEditor
                draft={panel.draft}
                items={items}
                operations={operations}
                locked={readOnly}
                onChange={(patch) =>
                  setPanel((p) =>
                    p?.kind === "transfer"
                      ? { ...p, draft: { ...p.draft, ...patch } }
                      : p,
                  )
                }
                onSubmit={submitTransfer}
              />
            )}
            {panel.kind === "receipt" && (
              <ReceiptEditor
                draft={panel.draft}
                items={items}
                locked={readOnly}
                onChange={(patch) =>
                  setPanel((p) =>
                    p?.kind === "receipt"
                      ? { ...p, draft: { ...p.draft, ...patch } }
                      : p,
                  )
                }
                onSubmit={submitReceipt}
              />
            )}
            {panel.kind === "fridge" && selected && (
              <FridgeDetail
                item={selected}
                observations={operations?.observations ?? []}
                locked={readOnly}
                onCorrect={(o) => openCorrection(selected, o)}
                onHistory={() => openHistory(selected)}
              />
            )}
            {panel.kind === "correction" && selected && (
              <CorrectionEditor
                item={selected}
                observation={panel.observation}
                draft={panel.draft}
                locked={readOnly}
                onChange={(patch) =>
                  setPanel((p) =>
                    p?.kind === "correction"
                      ? { ...p, draft: { ...p.draft, ...patch } }
                      : p,
                  )
                }
                onSubmit={submitCorrection}
              />
            )}
            {panel.kind === "share" && (
              <SharePanel
                snapshot={share}
                busy={shareBusy}
                error={!!fieldError}
                copied={copied}
                onRefresh={() => void refreshShare()}
                onCopy={() => void copyShare()}
              />
            )}
          </section>
        </>
      )}
    </>
  );
}
