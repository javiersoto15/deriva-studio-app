# Rehearsal: earning, progress and redeeming (/cartera/como-funciona)

Gold: `phone-touch`, compact design (326 px phone in a 358 px stage, off the bottom edge). Changed: three short
stories that play once instead of a loop, Deriva's tint ground, and the app's real components inside the phone.

Beats
- Earn: receipt code typed → "Verificando…" → +118, balance 742.
- Progress: "Ver mis puntos" → 624 counts to 742 and the bar fills → rewards already reached show "Canjear".
- Redeem: pre-step at the bar → live code with its bar draining → code read → "Que lo disfrutes", 142 left.

Kit: copied from the `stageshow` skill (MIT, `kit/LICENSE`). Only the stage, phone, cursor and script modules.
To update it, copy the same files again; nothing in `kit/` is edited.

Accessibility: the picture is `inert` and hidden from assistive technology, and the numbered steps say the same.
It can be stopped and replayed. Under reduced motion the result frame shows and nothing moves.

Captured: 390 (every beat), 320 (every beat), reduced motion still, es. Signed-in session with a mocked API.

Film (`film.mjs --gate`, 390): **does not end "rehearsal passed".** Fixed from it: the step list re-wrapping and moving
the page, the counter changing width, the stage remounting on start. Lines left standing:
- `kit override` ×6: the kit's own rules, which the Next bundle serves in the same stylesheet as the page.
- `framing`, 16 px side gutter: the gold's own compact gutter, kept so the phone's text stays readable.
- `tight control`: compares a button with one on the screen covered underneath it.
- `uneven padding`, QR card: a centred square code in a wider card, as in the app.
- `layout`, rewards list past the screen's height: the list runs off the crop on purpose.
- Sampling gaps of 13 to 55 ms on a shared dev server, so the tool calls its own motion scan inconclusive.

Assumptions: 624 + 118 = 742, then 742 − 600 = 142. The example QR opens the public menu, never a redemption.
Not checked: a real phone, Safari, and a fresh reviewer.
