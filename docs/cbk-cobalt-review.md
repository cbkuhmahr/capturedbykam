# Captured by Kam — Cobalt edition review

Design-only review branch, based on production commit `f0b90ac12d925cc41a785e4565e62459bdedeb3c`. Do not merge or promote without Kam's explicit approval.

- One shared Cobalt (#0047AB) design layer for 20 public/operational pages. Public navigation and portfolio are consistent; private delivery is deliberately minimal; studio admin and campaign manager use a dark cobalt workspace.
- The full-width bridge photograph leads into three covers for the separate portfolio and its keyboard and touch viewer. The “Find your photos” menu link and homepage button open the photo shop, where the event gallery listings live.
- Booking uses Cobalt accents for the process steps, senior portrait promotion, and form. About features Kam’s supplied portrait and his introduction about writing for The Eastern Echo. Existing booking, shop, checkout, admin, campaign, QR, Photo Day, product, and game screens retain their controls.
- No API, Supabase migration, authentication, payment, pricing, gallery date/naming, storage, customer records, or Vercel routing changes. No new serverless functions. The legacy font comparison utility and separate First & Goal sports workspace are not redesigned.

## Verification

`node --test tests/cbk-cobalt.test.cjs tests/delivery.test.js tests/function-budget-and-gallery-traffic.test.cjs` (isolated fixture tests; no production transactions). Static HTML validation checks IDs/forms and shared style links. Preview visual/mobile verification requires a usable browser and review URL. Real payment and client upload tests should use authorized sandbox/test data only; production approval is separate.
