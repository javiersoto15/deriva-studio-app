import * as React from "react";
import {
  Body,
  Container,
  Head,
  Html,
  Img,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import { TGC_SHOP, TGC_TERMS } from "../lib/tgc-promo";

// Trading Fest free-coffee voucher — sent by the Go backend after a claim on
// derivastudio.cl/promo?evento=tgc. Built to docs/email/tgc-cafe-voucher.html
// with LITERAL Go html/template placeholders:
//   {{.Code}}    formatted manual code, 4-4-4, e.g. TEST-1234-5678
//   {{.Expiry}}  Santiago time, e.g. 19/01/2027 13:00
// and the QR attached inline as Content-ID "deriva-qr" (<img src="cid:deriva-qr">).
//
// Marketing system, light edition (flyer continuity): Bricolage Grotesque
// headline with a copper second line, IBM Plex Mono for code, dates and
// place, the voucher itself on the dark ground with ochre labels. The sage §
// kicker is the single green moment. Flat grounds only.

const SITE = "https://derivastudio.cl";

const c = {
  ground: "#F4EDE6",
  card: "#FBF7F1",
  night: "#140D09",
  ink: "#201812",
  sand: "#E8DFCB",
  muted: "#67594D",
  mutedDark: "#B9A992",
  ochre: "#E0A155",
  copper: "#A8632A",
  green: "#3E6B4A",
  hair: "#D7C7AB",
} as const;

const display =
  "'Bricolage Grotesque', 'Helvetica Neue', Helvetica, Arial, sans-serif";
const mono =
  "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

export const TgcCoffeeVoucherSubject = "Tu café de regalo en Deriva";
export const TgcCoffeeVoucherPreview =
  "Muestra este código en la barra de Magnere 1570. Válido hasta {{.Expiry}}.";

export type TgcCoffeeVoucherProps = { code: string; expiry: string };

const label: React.CSSProperties = {
  margin: 0,
  fontFamily: mono,
  fontSize: "11px",
  lineHeight: "16px",
  letterSpacing: "0.14em",
  textTransform: "uppercase",
};

export default function TgcCoffeeVoucher({
  code = "{{.Code}}",
  expiry = "{{.Expiry}}",
}: TgcCoffeeVoucherProps) {
  return (
    <Html lang="es">
      <Head>
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
        <meta name="x-apple-disable-message-reformatting" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@500;800&family=IBM+Plex+Mono:wght@400;500&display=swap"
        />
      </Head>
      <Preview>{TgcCoffeeVoucherPreview}</Preview>
      <Body style={{ margin: 0, padding: "24px 0", backgroundColor: c.ground }}>
        <Container
          style={{
            width: "100%",
            maxWidth: "600px",
            margin: "0 auto",
            backgroundColor: c.card,
            border: `1px solid ${c.hair}`,
          }}
        >
          {/* Mast */}
          <Section style={{ padding: "28px 32px 0" }}>
            <table width="100%" cellPadding={0} cellSpacing={0} role="presentation">
              <tbody>
                <tr>
                  <td style={{ verticalAlign: "middle" }}>
                    <Img
                      src={`${SITE}/brand/logo-con-isotipo@3x.png`}
                      alt="Deriva Coffee Studio"
                      width={56}
                      height={56}
                      style={{ display: "block", border: 0 }}
                    />
                  </td>
                  <td
                    align="right"
                    style={{ ...label, verticalAlign: "middle", color: c.copper, textAlign: "right" }}
                  >
                    Magnere 1570 · Local 105
                    <br />
                    Providencia · Santiago
                  </td>
                </tr>
              </tbody>
            </table>
          </Section>

          {/* Headline */}
          <Section style={{ padding: "32px 32px 0" }}>
            <Text style={{ ...label, color: c.green }}>§ Trading Fest · Café de regalo</Text>
            <Text
              style={{
                margin: "12px 0 0",
                fontFamily: display,
                fontWeight: 800,
                fontSize: "38px",
                lineHeight: "40px",
                letterSpacing: "-0.02em",
                color: c.ink,
              }}
            >
              Tu café va
              <br />
              <span style={{ color: c.copper }}>por nosotros.</span>
            </Text>
            <Text
              style={{
                margin: "16px 0 0",
                fontFamily: display,
                fontWeight: 500,
                fontSize: "16px",
                lineHeight: "24px",
                color: c.muted,
              }}
            >
              Ven a {TGC_SHOP.street}, {TGC_SHOP.commune}, y muestra este código en la
              barra. Puedes enseñar el QR o dictar el código.
            </Text>
          </Section>

          {/* Voucher */}
          <Section style={{ padding: "28px 32px 0" }}>
            <table
              width="100%"
              cellPadding={0}
              cellSpacing={0}
              role="presentation"
              style={{ backgroundColor: c.night, borderRadius: "16px" }}
            >
              <tbody>
                <tr>
                  <td align="center" style={{ padding: "28px 24px 8px" }}>
                    <Text style={{ ...label, color: c.ochre, textAlign: "center" }}>
                      Muestra este código en la barra
                    </Text>
                  </td>
                </tr>
                <tr>
                  <td align="center" style={{ padding: "12px 24px 0" }}>
                    <table
                      cellPadding={0}
                      cellSpacing={0}
                      role="presentation"
                      style={{ backgroundColor: "#FFFFFF", borderRadius: "12px" }}
                    >
                      <tbody>
                        <tr>
                          <td style={{ padding: "14px" }}>
                            <img
                              src="cid:deriva-qr"
                              alt={`Código QR de tu café · ${code}`}
                              width={200}
                              height={200}
                              style={{ display: "block", width: "200px", height: "200px", border: 0 }}
                            />
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td align="center" style={{ padding: "20px 24px 0" }}>
                    <Text style={{ ...label, color: c.mutedDark, textAlign: "center" }}>
                      Código
                    </Text>
                    <Text
                      style={{
                        margin: "6px 0 0",
                        fontFamily: mono,
                        fontWeight: 500,
                        // 14 chars (XXXX-XXXX-XXXX) must fit a 375px phone.
                        fontSize: "24px",
                        lineHeight: "30px",
                        letterSpacing: "0.06em",
                        color: c.ground,
                        textAlign: "center",
                      }}
                    >
                      {code}
                    </Text>
                  </td>
                </tr>
                <tr>
                  <td align="center" style={{ padding: "20px 24px 28px" }}>
                    <table
                      width="100%"
                      cellPadding={0}
                      cellSpacing={0}
                      role="presentation"
                      style={{ borderTop: "1px solid rgba(232,223,203,0.22)" }}
                    >
                      <tbody>
                        <tr>
                          <td align="center" style={{ paddingTop: "16px" }}>
                            <Text style={{ ...label, color: c.mutedDark, textAlign: "center" }}>
                              Válido hasta
                            </Text>
                            <Text
                              style={{
                                margin: "6px 0 0",
                                fontFamily: mono,
                                fontWeight: 500,
                                fontSize: "18px",
                                lineHeight: "24px",
                                color: c.ochre,
                                textAlign: "center",
                              }}
                            >
                              {expiry}
                            </Text>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
              </tbody>
            </table>
          </Section>

          {/* Conditions */}
          <Section style={{ padding: "28px 32px 0" }}>
            <Text style={{ ...label, color: c.muted }}>Condiciones</Text>
            <table width="100%" cellPadding={0} cellSpacing={0} role="presentation" style={{ marginTop: "10px" }}>
              <tbody>
                {TGC_TERMS.map((term, i) => (
                  <tr key={term}>
                    <td
                      style={{
                        width: "28px",
                        verticalAlign: "top",
                        padding: "4px 0",
                        fontFamily: mono,
                        fontSize: "12px",
                        lineHeight: "22px",
                        color: c.copper,
                      }}
                    >
                      {String(i + 1).padStart(2, "0")}
                    </td>
                    <td
                      style={{
                        padding: "4px 0",
                        fontFamily: display,
                        fontSize: "15px",
                        lineHeight: "22px",
                        color: c.ink,
                      }}
                    >
                      {term}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>

          {/* Hours */}
          <Section style={{ padding: "24px 32px 28px" }}>
            <table
              width="100%"
              cellPadding={0}
              cellSpacing={0}
              role="presentation"
              style={{ borderTop: `1px solid ${c.hair}` }}
            >
              <tbody>
                <tr>
                  <td style={{ paddingTop: "16px" }}>
                    <Text style={{ ...label, color: c.copper }}>Horario</Text>
                    <Text
                      style={{
                        margin: "6px 0 0",
                        fontFamily: mono,
                        fontSize: "13px",
                        lineHeight: "20px",
                        color: c.ink,
                      }}
                    >
                      {TGC_SHOP.hours}
                    </Text>
                  </td>
                </tr>
              </tbody>
            </table>
          </Section>
        </Container>

        <Container style={{ width: "100%", maxWidth: "600px", margin: "0 auto" }}>
          <Text
            style={{
              margin: "16px 32px 0",
              fontFamily: display,
              fontSize: "12px",
              lineHeight: "18px",
              color: c.muted,
              textAlign: "center",
            }}
          >
            Recibes este correo porque pediste tu café en derivastudio.cl. No te
            inscribimos en ningún newsletter.
            <br />
            Deriva Coffee Studio · {TGC_SHOP.street}, {TGC_SHOP.commune}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

TgcCoffeeVoucher.PreviewProps = {
  code: "{{.Code}}",
  expiry: "{{.Expiry}}",
} satisfies TgcCoffeeVoucherProps;
