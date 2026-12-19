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
import { RULETA_TERMS } from "../lib/tgc-ruleta";

// Trading Fest roulette — verification email sent by the Go backend after a
// request on derivastudio.cl/ruleta. Built to docs/email/tgc-ruleta-link.html
// with ONE literal Go html/template placeholder:
//   {{.Link}}  https://derivastudio.cl/ruleta#token=…  (valid 15 minutes)
// used as the button href and as the copyable fallback line. No tracking:
// no pixels, no per-recipient query parameters, no redirect wrappers. The
// token lives in the fragment, which browsers never send to any server.
//
// Same light edition as the TGC coffee voucher (marketing system): Bricolage
// headline with a copper second line, IBM Plex Mono for labels and place,
// sage § kicker as the single green moment, flat grounds.

const SITE = "https://derivastudio.cl";

const c = {
  ground: "#F4EDE6",
  card: "#FBF7F1",
  night: "#140D09",
  ink: "#201812",
  muted: "#67594D",
  ochre: "#E0A155",
  copper: "#A8632A",
  green: "#3E6B4A",
  hair: "#D7C7AB",
} as const;

const display =
  "'Bricolage Grotesque', 'Helvetica Neue', Helvetica, Arial, sans-serif";
const mono =
  "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

export const TgcRuletaLinkSubject = "Tu giro en la ruleta de Deriva";
export const TgcRuletaLinkPreview =
  "Abre el enlace y gira por un pull legendario o raro. Dura 15 minutos.";

export type TgcRuletaLinkProps = { link: string };

const label: React.CSSProperties = {
  margin: 0,
  fontFamily: mono,
  fontSize: "11px",
  lineHeight: "16px",
  letterSpacing: "0.14em",
  textTransform: "uppercase",
};

export default function TgcRuletaLink({ link = "{{.Link}}" }: TgcRuletaLinkProps) {
  return (
    <Html lang="es">
      <Head>
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
        <meta name="x-apple-disable-message-reformatting" />
        <meta name="referrer" content="no-referrer" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@500;800&family=IBM+Plex+Mono:wght@400;500&display=swap"
        />
      </Head>
      <Preview>{TgcRuletaLinkPreview}</Preview>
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
                    Trading Fest
                    <br />
                    Estación Mapocho
                  </td>
                </tr>
              </tbody>
            </table>
          </Section>

          {/* Headline */}
          <Section style={{ padding: "32px 32px 0" }}>
            <Text style={{ ...label, color: c.green }}>§ Trading Fest · Ruleta</Text>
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
              Tu giro
              <br />
              <span style={{ color: c.copper }}>te espera.</span>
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
              Abre el enlace en tu teléfono y gira la ruleta. Puedes ganar un pull
              legendario (sobre grande) o un pull raro (sobre chico).
            </Text>
          </Section>

          {/* CTA */}
          <Section style={{ padding: "28px 32px 0" }}>
            <table cellPadding={0} cellSpacing={0} role="presentation" width="100%">
              <tbody>
                <tr>
                  <td
                    align="center"
                    style={{ backgroundColor: c.night, borderRadius: "999px" }}
                  >
                    <a
                      href={link}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: "block",
                        padding: "18px 24px",
                        fontFamily: display,
                        fontWeight: 800,
                        fontSize: "17px",
                        lineHeight: "20px",
                        color: c.ground,
                        textDecoration: "none",
                        textAlign: "center",
                      }}
                    >
                      Abrir la ruleta →
                    </a>
                  </td>
                </tr>
              </tbody>
            </table>
            <Text
              style={{
                margin: "14px 0 0",
                fontFamily: display,
                fontSize: "14px",
                lineHeight: "21px",
                color: c.muted,
                textAlign: "center",
              }}
            >
              El enlace dura <strong style={{ color: c.ink }}>15 minutos</strong> y es
              solo para ti. Si vence, pide otro en la página: tu resultado no cambia.
            </Text>
          </Section>

          {/* Fallback link */}
          <Section style={{ padding: "20px 32px 0" }}>
            <Text style={{ ...label, color: c.muted }}>¿El botón no abre?</Text>
            <Text
              style={{
                margin: "6px 0 0",
                fontFamily: mono,
                fontSize: "12px",
                lineHeight: "18px",
                color: c.ink,
                wordBreak: "break-all",
              }}
            >
              Copia este enlace en tu navegador:
              <br />
              <a href={link} style={{ color: c.copper, textDecoration: "underline" }}>
                {link}
              </a>
            </Text>
          </Section>

          {/* Rules */}
          <Section style={{ padding: "28px 32px 28px" }}>
            <table
              width="100%"
              cellPadding={0}
              cellSpacing={0}
              role="presentation"
              style={{ borderTop: `1px solid ${c.hair}` }}
            >
              <tbody>
                <tr>
                  <td colSpan={2} style={{ paddingTop: "16px" }}>
                    <Text style={{ ...label, color: c.muted }}>Cómo funciona</Text>
                  </td>
                </tr>
                {RULETA_TERMS.map((term, i) => (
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
            Recibes este correo porque pediste un giro en derivastudio.cl/ruleta. Si no
            fuiste tú, ignóralo. No te inscribimos en ningún newsletter.
            <br />
            Deriva Coffee Studio · Magnere 1570, Local 105, Providencia
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

TgcRuletaLink.PreviewProps = { link: "{{.Link}}" } satisfies TgcRuletaLinkProps;
