# Dark textured theme (SCP-170)

Look only. No content, price, access, payment or data rule changes. Approved by the owner from a mockup on 2026-12-21; references: codingelf.academy (dark, one yellow accent, flat rounded cards).

## 1. Where the theme lives

| What | Where |
|---|---|
| Page colour (`black` = `#0d0f14`), accent (`amber` scale, 500 = `#f5c80f`), cool grey scale (`stone`), `surface` and `texture` colours | `tailwind.config.ts` |
| Fonts: Poppins (`font-sans`), Bricolage Grotesque (`font-display`), JetBrains Mono (`font-mono`) | `app/layout.tsx` (CSS variables `--font-body`, `--font-display`, `--font-mono`), mapped in `tailwind.config.ts` |
| Textured background, pointer spotlight, `.hover-lift`, `.eyebrow`, steps path | `app/globals.css`, `components/Spotlight.tsx`, `components/home/StepsPath.tsx` |

The class names already used on the pages (`bg-black`, `text-amber-500`, `text-stone-400`) are kept; their colours changed in one place. New pages need nothing special.

## 2. Rules

- The texture is one fixed layer behind the content (`.site-texture`, `z-index: -1`). A full-page wrapper must not paint a solid background (`min-h-screen bg-black` is not allowed; the body keeps `bg-black`). Cards stay solid, so text never sits on the texture.
- The pointer spotlight (`.site-spot`) exists only for a mouse (`pointer: fine`); it is hidden for touch and for "reduce motion", and no listener is added there.
- Motion (card lift, travelling dot, typing lab) stops or shows its finished state for "reduce motion". The typing lab renders its finished code and result on the server.
- Section labels use `.eyebrow` (code-comment style, `// courses`). One hover style for cards: `.hover-lift` (lift 3px, yellow border).
- Buttons that take payment or lead to enrolment are flat yellow (`components/ctaStyles.ts`), dark text.

## 3. Deliberately unchanged

Emails (`#f59e0b`/`#d97706` inline styles), the Razorpay payment window colour, the certificate PDF gold, chart and confetti colour lists (`GitGraphVisualizer`, `RepoGraph`, `ExamResultModal`). `THEME-UNIT-006` names these files so a new hard-coded old amber is a decision, not an accident.

## 4. Checks

`tests/unit/theme.spec.ts` (THEME-UNIT-001..007: colour values, contrast ratios, fonts, texture and motion guards, no solid wrappers, no old amber, dark footer) and `tests/unit/code-highlight.spec.ts` (CHL-UNIT-001..006). Pages: the public UI specs and a visual check of home, courses, about, contact and labs on desktop and phone.
