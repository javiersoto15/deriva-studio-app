import { useTranslations } from "next-intl";
import { QRCodeSVG } from "qrcode.react";

/** The member QR and its spoken code. It identifies only; it never adds points. */
export function MemberCodeCard({ code }: { code: { token: string; backup: string } | null }) {
  const t = useTranslations("memberCode");
  return (
    <div className="c-qr">
      {code ? (
        <QRCodeSVG value={code.token} size={232} level="M" bgColor="#FFFFFF" fgColor="#241710" title={t("qr")} />
      ) : (
        <span className="c-skel" style={{ width: "min(232px, 100%)", aspectRatio: "1", background: "var(--c-track)" }} />
      )}
      <div style={{ textAlign: "center" }}>
        <p className="c-soft c-small">{t("dictate")}</p>
        {code ? (
          <p className="c-num c-qr__code" style={{ fontSize: 28 }}>{code.backup.replace(/^(\d{3})(\d{3})$/, "$1 $2")}</p>
        ) : (
          <span className="c-skel" style={{ width: 130, height: 28, margin: "6px auto", background: "var(--c-track)" }} />
        )}
      </div>
    </div>
  );
}
