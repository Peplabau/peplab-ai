import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  PaymentForm,
  type PaymentFormHandle,
  type PaymentFailureData,
  type PaymentFormGroup,
} from '@orchestrapay/react';
import { CONFIG } from '@/lib/config';
import { fetchCluchedOrderStatus } from '@/lib/cluched';
import { CreditCard, Loader2, Lock } from 'lucide-react';

type Props = {
  orderNumber: string;
  email: string;
  /** `pi_…` from our server. */
  paymentIntent: string;
  /**
   * Hosted checkout URL for the same intent — used when the customer picks
   * Apple Pay / Google Pay (embed cards only; redirect wallets).
   */
  checkoutUrl: string;
  amountLabel: string;
  onFailure?: (message: string) => void;
};

/**
 * Cards-only form: dashboard `pf_…` if set, else tenant gateway `stripe`
 * (this account’s live connector — not `stripe_embedded`).
 */
function cardsOnlyPaymentForm(): string | PaymentFormGroup[] {
  const pf = CONFIG.CLUCHED_PAYMENT_FORM_ID.trim();
  if (pf) return pf;
  return [{ gateways: [{ gatewayName: 'stripe' }] }];
}

/**
 * Peak-style Cluched checkout:
 * - Apple Pay / Google Pay buttons → hosted redirect
 * - `<PaymentForm />` cards-only embed on peplab.ai
 */
export default function CluchedPaymentEmbed({
  orderNumber,
  email,
  paymentIntent,
  checkoutUrl,
  amountLabel,
  onFailure,
}: Props) {
  const navigate = useNavigate();
  const formRef = useRef<PaymentFormHandle>(null);
  const [formReady, setFormReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const publicKey = CONFIG.CLUCHED_PUBLIC_KEY;

  const goToComplete = () => {
    navigate(
      `/checkout/complete?order=${encodeURIComponent(orderNumber)}&email=${encodeURIComponent(email)}`,
    );
  };

  const redirectToWalletCheckout = () => {
    if (!checkoutUrl) {
      onFailure?.('Wallet checkout is not available. Please pay by card below.');
      return;
    }
    window.location.assign(checkoutUrl);
  };

  // Clear the spinner once the iframe is up; fail clearly if it never finishes.
  useEffect(() => {
    setFormReady(false);
    setLoadError(null);
    const timer = window.setTimeout(() => {
      setFormReady((ready) => {
        if (!ready) {
          setLoadError(
            'Card form is taking too long to load. Try Apple Pay / Google Pay above, or refresh and try again.',
          );
        }
        return ready;
      });
    }, 20000);
    return () => window.clearTimeout(timer);
  }, [paymentIntent]);

  useEffect(() => {
    if (!orderNumber || !email) return;
    let cancelled = false;
    let attempts = 0;

    const poll = async () => {
      while (!cancelled && attempts < 150) {
        attempts += 1;
        try {
          const status = await fetchCluchedOrderStatus({ orderNumber, email });
          if (cancelled) return;
          if (status.paymentStatus === 'confirmed') {
            goToComplete();
            return;
          }
          if (status.providerStatus === 'canceled' || status.status === 'cancelled') {
            onFailure?.('Payment was canceled. You can try again with card below.');
            return;
          }
        } catch {
          /* keep polling */
        }
        await new Promise((r) => setTimeout(r, 4000));
      }
    };

    void poll();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderNumber, email, paymentIntent]);

  if (!publicKey) {
    return (
      <p className="text-sm text-rose-200">
        Card checkout is not configured (missing VITE_CLUCHED_PUBLIC_KEY).
      </p>
    );
  }

  return (
    <div className="rounded-2xl border border-[#2ED1B4]/45 bg-[#0a101c] shadow-[0_0_0_1px_rgba(46,209,180,0.08)] overflow-hidden">
      <div className="px-4 py-3.5 border-b border-white/10 flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-[#2ED1B4]/15 flex items-center justify-center">
          <CreditCard className="w-4 h-4 text-[#2ED1B4]" />
        </div>
        <h3 className="text-base font-semibold text-white tracking-tight">Payment</h3>
      </div>

      <div className="p-4 space-y-4">
        <div>
          <p className="text-sm text-white font-medium">Pay by card or Apple Pay</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center h-6 px-2 rounded bg-white text-[10px] font-bold text-[#1A1F71] tracking-wide">
              VISA
            </span>
            <span className="inline-flex items-center h-6 px-2 rounded bg-white text-[10px] font-bold text-[#EB001B]">
              Mastercard
            </span>
            <span className="inline-flex items-center h-6 px-2 rounded bg-white text-[10px] font-bold text-[#006FCF]">
              AMEX
            </span>
            <span className="inline-flex items-center h-6 px-2 rounded bg-black text-[10px] font-semibold text-white border border-white/20">
              Pay
            </span>
          </div>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={redirectToWalletCheckout}
            className="w-full h-12 rounded-xl bg-black text-white font-medium text-[15px] flex items-center justify-center gap-1.5 border border-white/25 hover:bg-zinc-900 transition-colors"
            aria-label="Buy with Apple Pay"
          >
            <span>Buy with</span>
            <span className="font-semibold tracking-tight"> Apple Pay</span>
          </button>
          <button
            type="button"
            onClick={redirectToWalletCheckout}
            className="w-full h-12 rounded-xl bg-white text-[#202124] font-medium text-[15px] flex items-center justify-center gap-2 hover:bg-gray-100 transition-colors"
            aria-label="Pay with Google Pay"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden>
              <path
                fill="#4285F4"
                d="M12 11.5v2.9h5.9c-.3 1.4-1.9 4.1-5.9 4.1a6.1 6.1 0 1 1 0-12.2 5.3 5.3 0 0 1 3.7 1.4l2.5-2.4A9.2 9.2 0 0 0 12 2.5 9.5 9.5 0 1 0 12 21.5c5.5 0 9.1-3.8 9.1-9.2 0-.6-.1-1.1-.2-1.6H12z"
              />
            </svg>
            <span>Google Pay</span>
          </button>
        </div>

        <div className="flex items-center gap-3 py-0.5">
          <div className="h-px flex-1 bg-white/15" />
          <span className="text-[10px] uppercase tracking-[0.14em] text-gray-500 font-medium">
            Or pay by card
          </span>
          <div className="h-px flex-1 bg-white/15" />
        </div>

        <div className="rounded-xl overflow-hidden bg-white border border-[#2ED1B4]/30">
          {!formReady && !loadError && (
            <div className="flex items-center gap-2 px-4 py-3 text-sm text-gray-600 border-b border-gray-100">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading secure card form…
            </div>
          )}
          {loadError && (
            <div className="px-4 py-3 text-sm text-rose-600 border-b border-rose-100 bg-rose-50">
              {loadError}
            </div>
          )}
          <PaymentForm
            key={paymentIntent}
            ref={formRef}
            publicKey={publicKey}
            paymentIntent={paymentIntent}
            paymentForm={cardsOnlyPaymentForm()}
            apiVersion="v202607"
            locale="en"
            saveCardsOnFile="never"
            style={{ theme: 'minimalist', poweredBy: false }}
            className="w-full min-h-[260px]"
            containerStyle={{ width: '100%', minHeight: 260 }}
            onReady={() => {
              setFormReady(true);
              setLoadError(null);
            }}
            onLoaded={() => {
              setFormReady(true);
              setLoadError(null);
            }}
            onPaymentSuccess={() => goToComplete()}
            onPaymentFailure={(err: PaymentFailureData) => {
              const message =
                err?.message ||
                err?.reason ||
                'Payment attempt failed. Please check your card details and try again.';
              onFailure?.(message);
            }}
          />
        </div>

        <p className="text-[11px] text-gray-400 flex items-start gap-2 leading-relaxed">
          <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#2ED1B4]" />
          <span>
            Card details are encrypted and sent straight to our secure payment processor. We never
            see or store your card number.
          </span>
        </p>

        <div className="flex items-baseline justify-between gap-2 pt-1">
          <span className="text-sm text-gray-400">Amount to pay:</span>
          <span className="text-xl font-bold text-[#2ED1B4] tabular-nums">{amountLabel}</span>
        </div>
        <p className="text-[10px] text-gray-500 leading-relaxed -mt-1">
          Your card is charged when you press Pay. Prices are in Australian dollars (AUD).
        </p>

        <button
          type="button"
          onClick={() => formRef.current?.submit()}
          className="w-full py-3.5 rounded-xl bg-[#2ED1B4] text-[#070A12] font-bold text-[15px] flex items-center justify-center gap-2 hover:brightness-110 transition shadow-[0_8px_24px_rgba(46,209,180,0.25)]"
        >
          <Lock className="w-4 h-4" />
          Pay {amountLabel} by card
        </button>
      </div>
    </div>
  );
}
