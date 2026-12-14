# CBK permanent campaign system
## Status
The reusable campaign tables and the cbk-campaigns Edge Function are deployed in the existing CBK Supabase project. The senior promotion is seeded as a private draft (10000 USD cents, 20 paid reservations). No payment is enabled. The website changes use the existing Square SDK configuration and cbk-pay route, existing admin cookie/proxy, and existing Resend configuration; no new Vercel serverless function or payment processor is required.
## Release gates
- Restore access to the actual domain-linked Vercel project. The team/domain record was found, but project and deployment API reads were denied. Verify preview before treating a GitHub merge as a live release.
- Generate one strong random relay secret (at least 32 characters), configure CBK_CAMPAIGN_RELAY_SECRET securely in both existing Vercel and Supabase environments. Do not commit it. The additional CBK_CAMPAIGN_PAYMENTS_ENABLED flag must remain false/unset until live readiness is confirmed. No new Square merchant account is required.
- Confirm existing Square merchant and production location, Resend sender, and card checkout. Add a separate sandbox fixture/configuration and verify successful charge, declined card, double-submit, concurrent last-slot booking, provider outage, refunds, and email delivery. Current adapter mock tests are not provider tests.
- Review public abuse controls/rate limits and an appropriate bot defense before enabling payment. Add durable reconciliation for held/charging/review reservations, verified refund workflow, receipt retry and owner notifications. No capacity may be released on an ambiguous payment.
- Owner/counsel must approve actual versioned terms and advance-payment operating workflow, including ORC/OAC applicable cancellation/refund rules, timely notices before eight weeks when required, and guardian consent. Database gates require legal_reviewed_at and payment_verified_at before opening any campaign. Do not mark either without actual completion. Admin can save/edit private drafts, publish only approved campaigns, pause and track confirmed sessions. Legal approval and payment-verification flags are intentionally not set by the draft editor.
- Review the admin ledger's 500-record query limit before higher-volume campaigns. The ledger flags eight-week deadlines but does not send automated notices or refunds; complete that operating workflow before accepting advance payments.
- Confirm published page in mobile browser. Test game, homepage, booking, gallery purchases and existing admin functions. No production payment test has been performed.
## Tests performed
Actual Supabase synthetic transaction: one-slot capacity, second hold rejected, immutable price and terms snapshot, draft not bookable; rollback left zero synthetic reservations. RLS enabled, anonymous/authenticated roles cannot read either table, anon cannot execute hold. Edge Function deployment returned ACTIVE, but its live HTTP behavior is not independently tested.
Node-style mocked payment adapter: verified exact server-derived 10000 cents despite customer amount=1, successful receipt path, decline, amount mismatch flagged for review, duplicate paid request not charged, disabled route no calls. Original gallery checkout code unchanged after removing added adapter and dispatch. Browser scripts parsed; real-browser tests outstanding.
## Campaign URLs
/promotions/ reusable public storefront
/senior-portraits/ permanent shortcut to the senior offer
/campaign-admin.html private data behind existing admin session API
/play/ existing three-chapter game, with studio conversion links
