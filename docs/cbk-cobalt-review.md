# Captured by Kam — Cobalt edition review

Design-only review branch, based on production commit `f0b90ac12d925cc41a785e4565e62459bdedeb3c`. Do not merge or promote without Kam's explicit approval.

- One shared Cobalt (#0047AB) design layer for 20 public/operational pages. Public navigation and portfolio are consistent; private delivery is deliberately minimal; studio admin and campaign manager use a dark cobalt workspace.
- Full-width existing bridge photograph; compact senior promotion, three portfolio covers leading to a dedicated portfolio with a keyboard/touch viewer, compact open-event gallery section, no ticker. Only the four images already presented in the public site/approved preview are included. The portfolio never queries client-gallery records.
- Existing booking, shop, checkout, admin, campaign, QR, Photo Day, product and game screens retain their existing controls. About is intentionally short until Kam provides his own introduction; no invented bio or quotation.
- No API, Supabase migration, authentication, payment, pricing, gallery date/naming, storage, customer records, or Vercel routing changes. No new serverless functions. The legacy font comparison utility and separate First & Goal sports workspace are not redesigned.

## Verification

`node --test tests/cbk-cobalt.test.cjs tests/delivery.test.js tests/function-budget-and-gallery-traffic.test.cjs` (isolated fixture tests; no production transactions). Static HTML validation checks IDs/forms and shared style links. Preview visual/mobile verification requires a usable browser and review URL. Real payment and client upload tests should use authorized sandbox/test data only; production approval is separate.
