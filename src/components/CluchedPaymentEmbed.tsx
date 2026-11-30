import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  PaymentForm,
  type PaymentFormHandle,
  type PaymentFormGroup,
} from '@orchestrapay/react';
import { CONFIG } from '@/lib/config';
import { fetchCluchedOrderStatus } from '@/lib/cluched';
import { Loader2 } from 'lucide-react';

type Props = {
  orderNumber: string;
  email: string;
  /** `pi_…` from our server (Cluched create-intent). */
  paymentIntent: string;
  /** Setup errors only — payment-attempt errors stay inside the Stripe embed. */
  onFailure?: (message: string) => void;
};

/**
 * Abdul: use Stripe Embedded form (not Connect / raw-PAN form).
 * Prefer dashboard `pf_…` when set; otherwise pin `stripe_embedded`.
 */
function stripeEmbeddedPaymentForm(): string | PaymentFormGroup[] {
  const pf = CONFIG.CLUCHED_PAYMENT_FORM_ID.trim();
  if (pf) return pf;
  return [{ gateways: [{ gatewayName: 'stripe_embedded' }] }];
}

/**
 * PDF Option C — React `<PaymentForm />` so the customer stays on peplab.ai.
 */
export default function CluchedPaymentEmbed({
  orderNumber,
  email,
  paymentIntent,
}: Props) {
  const navigate = useNavigate();
  const formRef = useRef<PaymentFormHandle>(null);
  const [readyMs, setReadyMs] = useState<number | null>(null);
  const publicKey = CONFIG.CLUCHED_PUBLIC_KEY;

  const goToComplete = () => {
    navigate(
      `/checkout/complete?order=${encodeURIComponent(orderNumber)}&email=${encodeURIComponent(email)}`,
    );
  };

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
          // Do not invent a second cancel message — leave UX to the embed.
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
    <div className="space-y-3">
      <div className="rounded-xl overflow-hidden bg-white border border-white/10">
        {readyMs == null && (
          <div className="flex items-center gap-2 px-4 py-3 text-sm text-gray-600 border-b border-gray-100">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading secure payment form…
          </div>
        )}
        <PaymentForm
          ref={formRef}
          publicKey={publicKey}
          paymentIntent={paymentIntent}
          paymentForm={stripeEmbeddedPaymentForm()}
          apiVersion="v202607"
          locale="en"
          saveCardsOnFile="never"
          style={{ theme: 'minimalist', poweredBy: false }}
          className="w-full min-h-[360px]"
          containerStyle={{ width: '100%', minHeight: 360 }}
          onLoaded={(ms) => setReadyMs(ms)}
          onPaymentSuccess={() => {
            goToComplete();
          }}
          // Decline / validation errors stay in the Stripe embed only (no duplicate banner).
        />
      </div>
      <button
        type="button"
        onClick={() => formRef.current?.submit()}
        className="w-full py-3 rounded-xl bg-gradient-to-r from-[#2ED1B4] to-[#8B5CF6] text-white font-semibold text-sm"
      >
        Pay now
      </button>
    </div>
  );
}
