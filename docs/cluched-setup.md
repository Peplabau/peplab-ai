# Cluched Orchestration setup (PEPLAB)

Verified against **Custom Orchestration Guide (1).pdf** (v1.0, API `v202607`).

## Integration method (PDF ch. 4)

We use **Option C — React `<PaymentForm />`** (`@orchestrapay/react`):

| PDF requirement | Our implementation |
|-----------------|-------------------|
| Create intent on server with **secret** key | Edge `cluched-create-intent` |
| Amount from order (not browser) | Order row `total` → cents |
| `return_url` + `webhooks` + `idempotency_key` | Set on intent create |
| Browser: **public** key only (`orch_pk_…`) | `VITE_CLUCHED_PUBLIC_KEY` |
| Pass `paymentIntent` (`pi_…`) into `<PaymentForm />` | `CluchedPaymentEmbed` |
| Stay on peplab.ai | Embed, no hosted redirect |
| `onPaymentSuccess` = UX only | Navigate to complete |
| Mark paid from **webhook** (+ status poll) | `cluched-webhook` + `cluched-order-status` |
| Optional `paymentForm` (`pf_…` or inline gateways) | `pf_…` if set; else `stripe_embedded` + `apple_pay` + `google_pay` |

## Payment methods (PDF ch. 9.5)

- **With `VITE_CLUCHED_PAYMENT_FORM_ID=pf_…`:** dashboard form (Cluched-configured).
- **Without `pf_…` (current):** inline form:
  - `stripe_embedded` — Stripe Embedded card (Abdul)
  - `apple_pay` / `google_pay` — official embed wallets (Cluched: enabled on tenant)

No custom Apple/Google buttons. No PayID on card checkout / card emails.

## 1. Keys

### Vercel / local (public only)

```env
VITE_CLUCHED_PUBLIC_KEY=orch_pk_…
# optional:
# VITE_CLUCHED_PAYMENT_FORM_ID=pf_…
```

Vite bakes `VITE_*` at **build** time — push to `main` (or redeploy) after changing.

### Supabase Edge Secrets

| Secret | Value |
|--------|--------|
| `CLUCHED_SECRET_KEY` | `orch_sk_…` |
| `CLUCHED_WEBHOOK_SECRET` | `openssl rand -hex 32` |
| `CLUCHED_API_BASE` | `https://api-eu1.orchestrapay.com` (match key region) |
| `CLUCHED_API_VERSION` | `v202607` |
| `CLUCHED_APP_URL` | `https://peplab.ai` |

## 2. Deploy

```bash
supabase db push
supabase functions deploy cluched-create-intent
supabase functions deploy cluched-webhook
supabase functions deploy cluched-order-status
```

Webhook (per intent): `https://<project>.supabase.co/functions/v1/cluched-webhook`

## 3. Test

1. Place order → card checkout on peplab.ai.
2. Confirm embed shows **card** + **Apple Pay** / **Google Pay** (device/browser permitting).
3. Pay → webhook marks `payment_status=confirmed` / `status=processing`.
4. `/checkout/complete` shows paid; email has **no** PayID/bank block for card orders.
