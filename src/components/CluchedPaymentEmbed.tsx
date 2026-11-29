import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PaymentForm, type PaymentFormHandle, type PaymentFailureData } from '@orchestrapay/react';
import { CONFIG } from '@/lib/config';
import { fetchCluchedOrderStatus } from '@/lib/cluched';
import { Loader2 } from 'lucide-react';

type Props = {
  orderNumber: string;
  email: string;
  /** `pi_…` from our server (Cluched create-intent). */
  paymentIntent: string;
  onFailure?: (message: string) => void;
};

/**
 * The hosted widget ignores `selectGateway` and opens on the first method
 * (PayPal) with nothing expanded. Mounting one gateway at a time shows that
 * method's form immediately. Stripe is the default.
 */
const CARD_GATEWAYS = [
  { id: 'stripe', label: 'Stripe' },
  { id: 'paypal', label: 'PayPal' },
  { id: 'airwallex_embedded', label: 'Airwallex' },
] as const;

/**
 * PDF Option C — React `<PaymentForm />` so the customer stays on peplab.ai.
 *
 * Guide rules we follow:
 * - publicKey (orch_pk_…) + paymentIntent (pi_…) only in the browser
 * - onPaymentSuccess / onPaymentFailure are UX only
 * - webhook + order-status polling are the source of truth for “paid”
 */
export default function CluchedPaymentEmbed({
  orderNumber,
  email,
  paymentIntent,
  onFailure,
}: Props) {
  const navigate = useNavigate();
  const formRef = useRef<PaymentFormHandle>(null);
  const [readyMs, setReadyMs] = useState<number | null>(null);
  const [gateway, setGateway] = useState<(typeof CARD_GATEWAYS)[number]['id']>('stripe');
  const publicKey = CONFIG.CLUCHED_PUBLIC_KEY;

  const goToComplete = () => {
    navigate(
      `/checkout/complete?order=${encodeURIComponent(orderNumber)}&email=${encodeURIComponent(email)}`,
    );
  };

  // PDF Option B/C companion: poll our server (updated by webhooks) until paid/canceled.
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
            onFailure?.('Payment was canceled. You can try again or use bank transfer.');
            return;
          }
        } catch {
          // Keep polling — transient network / webhook lag is expected.
        }
        await new Promise((r) => setTimeout(r, 4000));
      }
    };

    void poll();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- poll once per intent mount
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
        <div className="divide-y divide-gray-100 border-b border-gray-100">
          {CARD_GATEWAYS.map((method) => {
            const selected = gateway === method.id;
            return (
              <button
                key={method.id}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  if (method.id === gateway) return;
                  setReadyMs(null);
                  setGateway(method.id);
                }}
                className={`flex w-full items-center gap-3 px-4 py-3 text-left text-sm ${
                  selected ? 'bg-[#f4f7ff] text-gray-900' : 'bg-white text-gray-700'
                }`}
              >
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                    selected ? 'border-[#635bff]' : 'border-gray-300'
                  }`}
                >
                  {selected && <span className="h-2 w-2 rounded-full bg-[#635bff]" />}
                </span>
                <span className={selected ? 'font-semibold' : 'font-medium'}>{method.label}</span>
              </button>
            );
          })}
        </div>
        {readyMs == null && (
          <div className="flex items-center gap-2 px-4 py-3 text-sm text-gray-600 border-b border-gray-100">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading secure payment form…
          </div>
        )}
        {/* One gateway so its form is open immediately. Stripe is the initial choice. */}
        <PaymentForm
          key={gateway}
          ref={formRef}
          publicKey={publicKey}
          paymentIntent={paymentIntent}
          paymentForm={[{ gateways: [{ gatewayName: gateway }] }]}
          apiVersion="v202607"
          locale="en"
          saveCardsOnFile="never"
          style={{ theme: 'minimalist', poweredBy: false }}
          className="w-full min-h-[280px]"
          containerStyle={{ width: '100%', minHeight: 280 }}
          onLoaded={(ms) => {
            setReadyMs(ms);
          }}
          onPaymentSuccess={() => {
            // UX only — fulfilment is webhook-driven (guide ch. 4.4 / 8).
            goToComplete();
          }}
          onPaymentFailure={(err: PaymentFailureData) => {
            const message =
              err?.message ||
              err?.reason ||
              'Payment attempt failed. You can try again or use bank transfer below.';
            onFailure?.(message);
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
