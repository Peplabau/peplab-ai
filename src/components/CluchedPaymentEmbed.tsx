import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PaymentForm, type OrchestrapayStyle } from '@orchestrapay/react';
import { CONFIG } from '@/lib/config';
import { fetchCluchedOrderStatus } from '@/lib/cluched';
import { CreditCard, Loader2, Lock } from 'lucide-react';

type Props = {
  orderNumber: string;
  email: string;
  /** `pi_…` from our server (Cluched create-intent). */
  paymentIntent: string;
  /** Setup errors only — payment-attempt errors stay inside the embed. */
  onFailure?: (message: string) => void;
};

/**
 * Guide ch. 9 — detached checkout, badge hidden, one gateway per embed so
 * the card form is open and wallets stay their own buttons. Same payment
 * intent on every form (guide §9.5). Gateway codes are the guide's list.
 */
const CHECKOUT_STYLE: OrchestrapayStyle = {
  theme: 'detached',
  poweredBy: false,
  custom: {
    base: {
      fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      fontSize: '15px',
      fontColorPrimary: '#111827',
      fontColorSecondary: '#6b7280',
      backgroundPrimary: '#ffffff',
      backgroundSecondary: '#ffffff',
      iconColor: '#111827',
      borderColor: '#e5e7eb',
      borderWidth: '1px',
      borderStyle: 'solid',
      borderRadius: '12px',
    },
    invalid: {
      fontColorPrimary: '#b42318',
      borderColor: '#ef4444',
    },
    rules: {
      '.button-primary': {
        base: {
          backgroundColor: '#5b4dff',
          color: '#ffffff',
          borderRadius: '10px',
          fontWeight: '600',
          fontSize: '15px',
          height: '48px',
          width: '100%',
          borderWidth: '0px',
          boxShadow: 'none',
        },
        hover: { backgroundColor: '#4a3df0' },
      },
      '.fast-checkout-button': {
        base: {
          backgroundColor: '#ffffff',
          color: '#111827',
          borderRadius: '12px',
          height: '52px',
          width: '100%',
          borderWidth: '1px',
          borderStyle: 'solid',
          borderColor: '#e5e7eb',
          boxShadow: 'none',
        },
        hover: { backgroundColor: '#f8fafc' },
      },
    },
  },
};

/** Top to bottom, matching the checkout layout. Card stays the open form. */
const METHODS = [
  { gatewayName: 'apple_pay', kind: 'wallet' },
  { gatewayName: 'stripe_embedded', kind: 'card' },
  { gatewayName: 'google_pay', kind: 'wallet' },
  { gatewayName: 'paypal', kind: 'wallet' },
  { gatewayName: 'airwallex_embedded', kind: 'wallet' },
] as const;

export default function CluchedPaymentEmbed({
  orderNumber,
  email,
  paymentIntent,
}: Props) {
  const navigate = useNavigate();
  const [cardReady, setCardReady] = useState(false);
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
      <div className="flex items-center gap-3 text-white">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#143d32] text-[#3ecf8e]">
          <CreditCard className="h-4 w-4" />
        </span>
        <h2 className="text-lg font-semibold">Payment</h2>
      </div>
      <p className="text-sm font-medium text-white">Pay by card or Apple Pay</p>

      {METHODS.map((method) => (
        <div
          key={method.gatewayName}
          className={
            method.kind === 'card'
              ? 'overflow-hidden rounded-2xl bg-white shadow-sm'
              : 'overflow-hidden rounded-xl bg-white shadow-sm'
          }
        >
          {method.kind === 'card' && !cardReady && (
            <div className="flex items-center gap-2 border-b border-gray-100 px-4 py-3 text-sm text-gray-600">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading secure payment form…
            </div>
          )}
          <PaymentForm
            publicKey={publicKey}
            paymentIntent={paymentIntent}
            paymentForm={[{ gateways: [{ gatewayName: method.gatewayName }] }]}
            apiVersion="v202607"
            locale="en"
            saveCardsOnFile="never"
            style={CHECKOUT_STYLE}
            className="w-full"
            containerStyle={{
              width: '100%',
              minHeight: method.kind === 'card' ? 280 : 56,
            }}
            onLoaded={() => {
              if (method.kind === 'card') setCardReady(true);
            }}
            onPaymentSuccess={() => {
              goToComplete();
            }}
          />
        </div>
      ))}

      <p className="flex items-start gap-2 text-xs leading-relaxed text-gray-400">
        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          Card details are encrypted and sent straight to our secure payment processor. We never see
          or store your card number.
        </span>
      </p>
    </div>
  );
}
