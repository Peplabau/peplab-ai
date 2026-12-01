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
  /** Reserved for setup errors only — attempt errors stay in the embed. */
  onFailure?: (message: string) => void;
};

/**
 * Guide ch. 9.5 + @orchestrapay/react types:
 * - Prefer dashboard `pf_…` when set (Cluched-configured methods)
 * - Else inline: Stripe Embedded + Apple Pay + Google Pay
 *   (Cluched: wallets enabled server-side — integration must include them)
 */
function checkoutPaymentForm(): string | PaymentFormGroup[] {
  const pf = CONFIG.CLUCHED_PAYMENT_FORM_ID.trim();
  if (pf) return pf;
  return [
    {
      gateways: [
        { gatewayName: 'stripe_embedded' },
        { gatewayName: 'apple_pay' },
        { gatewayName: 'google_pay' },
      ],
    },
  ];
}

/**
 * PDF Option C — React `<PaymentForm />` so the customer stays on peplab.ai.
 * Official embed shows branded wallet + card UI (no custom Apple/Google buttons).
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
          paymentForm={checkoutPaymentForm()}
          apiVersion="v202607"
          locale="en"
          saveCardsOnFile="never"
          style={{ theme: 'minimalist', poweredBy: false }}
          className="w-full min-h-[360px]"
          containerStyle={{ width: '100%', minHeight: 360 }}
          onLoaded={(ms) => setReadyMs(ms)}
          onPaymentSuccess={() => {
            // UX only — order is marked paid by webhook / status poll (guide).
            goToComplete();
          }}
          onPaymentFailure={(err) => {
            // Guide: callbacks are UX only. Keep the embed's own message; do not
            // re-copy it into a second banner (duplicate wording).
            console.warn('[cluched] payment attempt failed', err?.reason, err?.message);
          }}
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
