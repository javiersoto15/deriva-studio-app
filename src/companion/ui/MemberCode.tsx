import { useTranslations } from "next-intl";
import { QRCodeSVG } from "qrcode.react";
import type { ReactNode } from "react";
import { Ticket } from "./Ticket";

/** The member QR and its spoken code. It identifies only; it never adds points. */
export function MemberCodeCard({ code, foot }: { code: { token: string; backup: string } | null; foot?: ReactNode }) {
  const t = useTranslations("memberCode");
  return (
    <Ticket
      code={
        code ? (
          <QRCodeSVG value={code.token} size={232} level="M" bgColor="#FFFFFF" fgColor="#241710" title={t("qr")} />
        ) : (
          <span className="c-skel" style={{ width: "min(232px, 100%)", aspectRatio: "1", background: "var(--c-track)" }} />
        )
      }
    >
      <p className="c-soft c-small">{t("dictate")}</p>
      {code ? (
        <p className="c-num c-ticket__number">{code.backup.replace(/^(\d{3})(\d{3})$/, "$1 $2")}</p>
      ) : (
        <span className="c-skel" style={{ width: 160, height: 32, margin: "2px auto", background: "var(--c-track)" }} />
      )}
      {foot ? <div className="c-ticket__foot">{foot}</div> : null}
    </Ticket>
  );
}
