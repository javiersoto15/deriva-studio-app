"use client";
import { useEffect, useState } from "react";
import type { PurchasingAPI } from "../../../../src/kitchen-purchasing/client";
import { errorMessage } from "../../../../src/kitchen-purchasing/copy";
import { Banner, Loading } from "./ui";

/**
 * The original is fetched with the bearer and shown from a blob URL. PDF is
 * framed (CSP frame-src allows blob:); XML is rendered as escaped,
 * indented text — never parsed into HTML.
 */
export function OriginalPane({ api, invoiceId, kind }: { api: PurchasingAPI; invoiceId: string; kind: "xml" | "pdf" }) {
  const [url, setUrl] = useState<string | null>(null);
  const [xml, setXml] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    let objectUrl: string | null = null;
    setError("");
    api
      .invoiceSource(invoiceId)
      .then(async (blob) => {
        if (!live) return;
        if (kind === "xml" || /xml/.test(blob.type)) setXml(prettyXml(await blob.text()));
        else {
          objectUrl = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
          setUrl(objectUrl);
        }
      })
      .catch((e) => live && setError(errorMessage(e)));
    return () => {
      live = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [api, invoiceId, kind, attempt]);

  async function download() {
    try {
      const blob = await api.invoiceSource(invoiceId);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `factura-${invoiceId}.${kind}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <div className="kp-original">
      <div className="kp-original-head">
        <span className="stock-mono kp-small">ORIGINAL · {kind.toUpperCase()}</span>
        <button className="stock-text-button" onClick={() => void download()}>
          Descargar original
        </button>
      </div>
      {error ? (
        <Banner tone="blocking" actions={<button className="stock-button stock-button--outline" onClick={() => setAttempt((n) => n + 1)}>Reintentar</button>}>
          {error}
        </Banner>
      ) : url ? (
        <iframe className="kp-original-frame" src={url} title="Factura original" />
      ) : xml !== null ? (
        <pre className="kp-original-xml">{xml}</pre>
      ) : (
        <Loading label="Cargando original…" />
      )}
    </div>
  );
}

/** Indents XML text for reading. Output is plain text rendered inside <pre>. */
export function prettyXml(source: string): string {
  const tokens = source.replace(/>\s+</g, "><").split(/(?=<)|(?<=>)/);
  let depth = 0;
  const out: string[] = [];
  for (const t of tokens) {
    if (!t.trim()) continue;
    if (/^<\//.test(t)) depth = Math.max(0, depth - 1);
    out.push("  ".repeat(depth) + t.trim());
    if (/^<[^!?/][^>]*[^/]>$/.test(t) && !/^<[^>]+>[^<]+<\//.test(t)) depth++;
  }
  return out.join("\n");
}
