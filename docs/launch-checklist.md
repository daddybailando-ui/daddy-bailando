# Launch checklist (M10)

This is the list to work through before Carl approves and Laszlo changes DNS (PRD sections 19 and 20). Items marked **Owner** need a person; the rest are done in code or by running a command. Tick them off in the pull request that releases the site.

## 1. Accounts and keys (Owner: Carl, Laszlo)

Names of every setting are in `.env.example`. Real values go into the host's settings, never into code.

- [ ] Supabase project (EU region), `DATABASE_URL` (pooled), `DATABASE_MIGRATE_URL` (direct), the two public keys and the service role key.
- [ ] `ADMIN_ALLOWED_EMAILS` holds Carl, David and Laszlo; each has set up two-step verification.
- [ ] Cloudflare R2: private and public buckets, access keys, `NEXT_PUBLIC_MEDIA_BASE_URL` pointing at the public bucket only.
- [ ] Stripe live `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` are set in Production. Configure `https://<site-host>/api/webhooks/stripe` for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded` and `charge.dispute.created`. The current hosted Checkout flow does not use `STRIPE_PUBLISHABLE_KEY`. Redeploy after changing provider variables so availability is rebuilt into the site. Sandbox keys stay on staging (FR-SHOP-18).
- [ ] PayPal live `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID` and `PAYPAL_ENV=live` are set in Production. Configure `https://<site-host>/api/webhooks/paypal` for `CHECKOUT.ORDER.APPROVED`, `PAYMENT.CAPTURE.COMPLETED`, `PAYMENT.CAPTURE.DENIED`, `PAYMENT.CAPTURE.REFUNDED` and `CUSTOMER.DISPUTE.CREATED`. Run `npx tsx --env-file=.env.local scripts/register-paypal-webhook.ts` after the keys are in the environment. Sandbox keys stay on staging (FR-SHOP-18). Redeploy after changing these values so PayPal appears next to card checkout.
- [ ] `LINK_SECRET` is a long random value, created once and never changed (changing it breaks every issued link); production checkout is disabled without it.
- [x] Resend domain verified (SPF, DKIM), `MAIL_FROM` is `Daddy Bailando <hello@daddybailando.com>` and `MAIL_TO_CARL` is set.
- [ ] Turnstile keys, Upstash Redis URL and token, Plausible domain.
- [ ] `SITE_URL` is the final address (`https://www.daddybailando.com`). DNS already serves the portal on daddybailando.com (www); set this in the host so share cards and the sitemap match. The app also maps the apex and the Vercel production alias.

## 2. Database and worker (run once per environment)

1. `npm run db:migrate` against the direct connection.
2. Deploy the audio worker (`worker/`, has a Dockerfile) with its own R2 keys.
3. Open `/admin`, sign in with two-step verification, check the activity page shows no errors.
4. Confirm daily database backups are on in Supabase and audio exists in two places (NFR-07).

## 3. Content (Owner: Carl)

- [ ] First group of about 20 songs chosen. Rights document attached to each (publishing is blocked without it).
- [ ] Load them with the bulk import (`/admin/import`): CSV plus files. Read the import report and fix every row marked failed.
- [ ] Each song has a cover, story, credits and a price; one song is marked featured.
- [ ] Settings: seller name, address and VAT id; contact email; social links; partner stations that confirmed.
- [ ] Plans and prices for the Subscribe page (or keep the notify-me preview).
- [ ] Portrait, character or no person; press kit files; About story text.
- [ ] Remove the sample songs (they only appear when no database is connected).

## 4. Legal (Owner: lawyer, tax adviser)

- [ ] Privacy, terms of sale, imprint, cookie notice, licensing terms and the AI statement are checked and the `legal` texts in `messages/` replaced where needed. Placeholders in square brackets are all gone.
- [ ] Checkout consent wording confirmed.
- [ ] VAT rate and whether prices include VAT confirmed (`settings`).
- [ ] Processor agreements signed with Supabase, Cloudflare, Stripe, PayPal, Resend, Upstash and the host.
- [ ] Set `LEGAL_REVIEWED=true`; the draft notice disappears from the legal pages.
- [ ] Decide whether `'unsafe-inline'` for scripts is acceptable (decision 33).

## 5. Private test link for Carl

1. Deploy to staging with `NOINDEX=true`, sandbox payment keys and the staging database. Every page then sends `X-Robots-Tag: noindex` and `robots.txt` blocks everything.
2. Send Carl the staging address. He checks: browse and search, play and queue, sign in and buy several songs in one payment, buy all/select tracks on an album, download from the order confirmation and profile Downloads section, expired link and new link, licence request, station registration, contact form, language change, mobile menu.
3. Carl approves in writing (email is enough).

## 6. Automated checks (all must be green)

- [ ] `npm run lint`, `npm run typecheck`, `npm run i18n:check`, `npm test`.
- [ ] `npm run build` on a clean checkout.
- [ ] `npm run test:e2e` (desktop and mobile projects).
- [ ] Lighthouse CI in GitHub Actions: mobile scores of 90 or more for performance, accessibility, best practices and search, LCP under 2.5 s, layout shift under 0.1 (NFR-03, NFR-04). Run it against staging with real songs as well.
- [ ] Media bucket on its own address (for example `media.<domain>`) with Cloudflare caching, and `NEXT_PUBLIC_MEDIA_BASE_URL` pointed at it. The `r2.dev` address is slow and not meant for live sites; it is the main reason the home page's largest paint is about 4.5 s locally (decision 63).
- [ ] About page: real portrait or photos from Carl (FR-ABOUT-01, FR-ABOUT-04), and the lawyer's wording for the AI section (FR-ABOUT-03). The editing notes are no longer shown to visitors.
- [ ] First-load JavaScript under 170 KB compressed (NFR-03). Last measured locally: about 255 KB on a static page; see "Known gaps" below.

## 7. Device QA (Owner: Carl, David, Laszlo)

Check on real devices (NFR-02, NFR-05, NFR-06): iPhone with iOS 16 or newer, Android 10 or newer, current and previous Chrome, Safari, Firefox and Edge. At 320, 390, 768, 1024 and 1440 px: no sideways scrolling, tap targets at least 48 px, keyboard use everywhere, visible focus, 200 percent text size, reduced motion on. Play a song, lock the phone, check the lock screen controls and that music continues across pages.

## 8. Go live (Owner: Laszlo, David)

1. Save the current daddybailando.com first (export and screenshots).
2. List every old address and add it to `src/lib/redirects.ts` as `{ from, to }`; deploy and test each one returns a permanent redirect.
3. Production deploy with `NOINDEX` empty, live keys and `SITE_URL` set. Run one real purchase with a small amount and refund it from `/admin/orders`.
4. DNS already points at the portal (`https://www.daddybailando.com`). Check HTTPS, HSTS header and `https://www.daddybailando.com/sitemap.xml`. Confirm the sitemap lists `www.daddybailando.com`, not the Vercel alias.
5. Submit the sitemap in search consoles. Watch the admin activity page and the Plausible dashboard for the first day.

## Known gaps at handover

- **Performance on this machine:** a local Lighthouse run of the production build gave performance 78 to 87 (accessibility 95 to 100, best practice 92, search 100; LCP about 1 s, no layout shift). The shortfall is total blocking time on a slow development PC, with about 255 KB of script on every page (framework about 150 KB). Search, checkout, player and cookie dialogs already load only when used. Next steps if CI or staging confirm it: trim the messages sent to the browser, and load the mobile menu and language menu on first use.
- **de, es, fr text:** English copy until Phase 2 translations (decision 32).
- **Open questions:** see the end of `docs/decisions.md`.
