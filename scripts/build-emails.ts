import { render } from "@react-email/render";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import AperturaAnnouncement, {
  AperturaAnnouncementSubject,
  AperturaAnnouncementPreview,
} from "../src/emails/AperturaAnnouncement";
import AperturaActivation, {
  AperturaActivationSubject,
  AperturaActivationPreview,
} from "../src/emails/AperturaActivation";
import AperturaReminder, {
  AperturaReminderSubject,
  AperturaReminderPreview,
} from "../src/emails/AperturaReminder";
import TgcCoffeeVoucher, {
  TgcCoffeeVoucherSubject,
  TgcCoffeeVoucherPreview,
} from "../src/emails/TgcCoffeeVoucher";
import TgcRuletaLink, {
  TgcRuletaLinkSubject,
  TgcRuletaLinkPreview,
} from "../src/emails/TgcRuletaLink";
import { RULETA_TERMS } from "../src/lib/tgc-ruleta";

const tgcRuletaText = [
  "TU GIRO TE ESPERA.",
  "Trading Fest · Ruleta",
  "",
  "Abre el enlace en tu teléfono y gira la ruleta. Puedes ganar un pull legendario (sobre grande) o un pull raro (sobre chico).",
  "",
  "Abrir la ruleta:",
  "{{.Link}}",
  "",
  "El enlace dura 15 minutos y es solo para ti. Si vence, pide otro en la página: tu resultado no cambia.",
  "",
  "Cómo funciona",
  ...RULETA_TERMS.map((t, i) => `${String(i + 1).padStart(2, "0")}  ${t}`),
  "",
  "Recibes este correo porque pediste un giro en derivastudio.cl/ruleta. Si no fuiste tú, ignóralo. No te inscribimos en ningún newsletter.",
  "Deriva Coffee Studio · Magnere 1570, Local 105, Providencia",
  "",
].join("\n");

const tgcVoucherText = [
  "TU CAFÉ VA POR NOSOTROS.",
  "Trading Fest · Café de regalo",
  "",
  "Ven a Magnere 1570, Local 105, Providencia, y muestra este código en la barra.",
  "Puedes enseñar el QR (imagen adjunta) o dictar el código.",
  "",
  "Código:        {{.Code}}",
  "Válido hasta:  {{.Expiry}}",
  "",
  "Condiciones",
  "01  Un café gratis por correo.",
  "02  Se canjea solo en el local: Magnere 1570, Local 105, Providencia.",
  "03  Un solo uso.",
  "04  Válido por un mes calendario desde que te inscribes.",
  "",
  "Horario: Lun–Vie 08:00–21:00 · Sáb 10:00–21:00 · Dom cerrado",
  "",
  "Recibes este correo porque pediste tu café en derivastudio.cl. No te inscribimos en ningún newsletter.",
  "Deriva Coffee Studio · Magnere 1570, Local 105, Providencia",
  "",
].join("\n");

// Go html/template drops HTML comments anyway; strip React's markers so the
// handed-over file is exactly what Go will send.
function stripReactComments(html: string): string {
  return html.replace(/<!--(?!\[if)[\s\S]*?-->/g, "");
}

function stripImagePreloads(html: string): string {
  return html.replace(
    /\s*<link[^>]*rel=("|')preload\1[^>]*as=("|')image\2[^>]*\/?>\s*/gi,
    "",
  );
}

type Template = {
  name: string;
  subject: string;
  preview: string;
  htmlOut: string;
  txtOut: string;
  render: () => Promise<{ html: string; text: string }>;
};

const templates: Template[] = [
  {
    name: "Apertura Announcement",
    subject: AperturaAnnouncementSubject,
    preview: AperturaAnnouncementPreview,
    htmlOut: resolve("docs/email/apertura-announcement.html"),
    txtOut: resolve("docs/email/apertura-announcement.txt"),
    render: async () => ({
      html: stripImagePreloads(
        await render(AperturaAnnouncement(), { pretty: true }),
      ),
      text: await render(AperturaAnnouncement(), { plainText: true }),
    }),
  },
  {
    name: "Apertura Activation",
    subject: AperturaActivationSubject,
    preview: AperturaActivationPreview,
    htmlOut: resolve("docs/email/apertura-activation.html"),
    txtOut: resolve("docs/email/apertura-activation.txt"),
    render: async () => {
      // Build artifact uses the static preview props so the file is inspectable.
      // At send time, Resend personalization replaces {{welcome_code}} and
      // {{token}} per recipient — see §3.5 / §3.6 of the companion spec.
      const props = AperturaActivation.PreviewProps;
      return {
        html: stripImagePreloads(
          await render(AperturaActivation(props), { pretty: true }),
        ),
        text: await render(AperturaActivation(props), { plainText: true }),
      };
    },
  },
  {
    name: "Apertura Reminder",
    subject: AperturaReminderSubject,
    preview: AperturaReminderPreview,
    htmlOut: resolve("docs/email/apertura-reminder.html"),
    txtOut: resolve("docs/email/apertura-reminder.txt"),
    render: async () => {
      const props = AperturaReminder.PreviewProps;
      return {
        html: stripImagePreloads(
          await render(AperturaReminder(props), { pretty: true }),
        ),
        text: await render(AperturaReminder(props), { plainText: true }),
      };
    },
  },
  {
    name: "TGC Coffee Voucher (Go html/template)",
    subject: TgcCoffeeVoucherSubject,
    preview: TgcCoffeeVoucherPreview,
    htmlOut: resolve("docs/email/tgc-cafe-voucher.html"),
    txtOut: resolve("docs/email/tgc-cafe-voucher.txt"),
    render: async () => {
      // Literal {{.Code}} / {{.Expiry}} stay in the output for Go to fill.
      const props = TgcCoffeeVoucher.PreviewProps;
      return {
        html: stripReactComments(
          stripImagePreloads(await render(TgcCoffeeVoucher(props), { pretty: true })),
        ),
        // Hand-set plain text: the auto version runs the numbered conditions together.
        text: tgcVoucherText,
      };
    },
  },
  {
    name: "TGC Ruleta link (Go html/template)",
    subject: TgcRuletaLinkSubject,
    preview: TgcRuletaLinkPreview,
    htmlOut: resolve("docs/email/tgc-ruleta-link.html"),
    txtOut: resolve("docs/email/tgc-ruleta-link.txt"),
    render: async () => {
      // Literal {{.Link}} stays in the output for Go to fill.
      const props = TgcRuletaLink.PreviewProps;
      return {
        html: stripReactComments(
          stripImagePreloads(await render(TgcRuletaLink(props), { pretty: true })),
        ),
        text: tgcRuletaText,
      };
    },
  },
];

async function build() {
  for (const t of templates) {
    const { html, text } = await t.render();
    writeFileSync(t.htmlOut, html, "utf8");
    writeFileSync(t.txtOut, text, "utf8");
    console.log(`✓ ${t.name}`);
    console.log(`  Subject:   ${t.subject}`);
    console.log(`  Preheader: ${t.preview}`);
    console.log(`  HTML:      ${t.htmlOut}`);
    console.log(`  Text:      ${t.txtOut}`);
  }
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
