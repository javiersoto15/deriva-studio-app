# Rehearsal: earning, progress and redeeming (/cartera/como-funciona)

Gold: `phone-touch`, compact design. Changed: three short stories that play once instead of a loop, no device frame,
and the app's real components set straight on the dark Room. The stage is drawn at 436 x 550 and shown at about 0.82,
so nothing in it passes for a live control.

Beats
- Earn: receipt code typed → "Verificando…" → +118, balance 742.
- Progress: "Ver mis puntos" → 624 counts to 742 and the bar fills → rewards already reached show "Canjear".
- Redeem: pre-step at the bar → live code with its bar draining → code read → "Que lo disfrutes", 142 left.

Kit: copied from the `stageshow` skill (MIT, `kit/LICENSE`). Only the stage, cursor and script modules.
To update it, copy the same files again; nothing in `kit/` is edited.

Accessibility: the picture is `inert` and hidden from assistive technology, and the numbered steps say the same.
It can be stopped and replayed. Under reduced motion the result frame shows and nothing moves.

Captured: 320, 390 and 1440 while playing, and the reduced motion still at 390, es. Signed-in session with a mocked API.
The earlier `film.mjs --gate` run was for the version with the phone frame and has not been repeated.

Assumptions: 624 + 118 = 742, then 742 − 600 = 142. The example QR opens the public menu, never a redemption.
Not checked: a real phone, Safari, and a fresh reviewer.
