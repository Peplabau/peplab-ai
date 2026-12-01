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

/** Shown in the layout, but not connected yet — visual only, not a payment form. */
const LOCKED_METHODS = [
  { id: 'google_pay', label: 'Google Pay', mark: 'google' },
  { id: 'crypto', label: 'Crypto', mark: 'crypto' },
] as const;

function MethodMark({ mark }: { mark: (typeof LOCKED_METHODS)[number]['mark'] }) {
  if (mark === 'google') {
    return (
      <svg viewBox="0 0 18 18" className="h-4 w-4" aria-hidden="true">
        <path fill="#4285F4" d="M17.6 9.2c0-.6-.1-1.2-.2-1.8H9v3.4h4.8c-.2 1.1-.9 2.1-1.8 2.7v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.5z" />
        <path fill="#34A853" d="M9 18c2.4 0 4.5-.8 6-2.2l-2.9-2.2c-.8.6-1.9.9-3.1.9-2.4 0-4.4-1.6-5.1-3.8H.9v2.3C2.4 16 5.5 18 9 18z" />
        <path fill="#FBBC05" d="M3.9 10.7c-.2-.6-.3-1.2-.3-1.7s.1-1.2.3-1.7V5H.9C.3 6.2 0 7.6 0 9s.3 2.8.9 4l3-2.3z" />
        <path fill="#EA4335" d="M9 3.6c1.3 0 2.5.5 3.4 1.3l2.6-2.6C13.5.9 11.4 0 9 0 5.5 0 2.4 2 0.9 5l3 2.3C4.6 5.2 6.6 3.6 9 3.6z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" className="h-4 w-4 text-[#f7931a]" aria-hidden="true">
      <circle cx="8" cy="8" r="7" fill="currentColor" />
      <path fill="#fff" d="M10.7 7.1c.2-1.2-.7-1.8-1.9-2.2l.4-1.5-.9-.2-.4 1.5c-.2 0-.5-.1-.7-.1l.4-1.5-.9-.2-.4 1.5-1.4-.4-.3 1 .9.2s.3 0 .3.1l-.6 2.3c0 .1-.1.2-.3.1l-.9-.2-.5 1.1 1.3.3c.2 0 .4.1.6.1l-.4 1.6.9.2.4-1.5c.3.1.5.1.8.2l-.4 1.5.9.2.4-1.6c1.5.3 2.6.2 3.1-1.2.4-1.1 0-1.7-.8-2.1.6-.1 1-0.5 1.1-1.3zm-2 2.8c-.3 1.1-2.1.5-2.7.4l.5-1.9c.6.2 2.5.4 2.2 1.5zm.3-2.8c-.3 1-1.6.5-2.1.4l.4-1.7c.5.1 1.9.3 1.7 1.3z" />
    </svg>
  );
}

function LockedMethod({
  label,
  mark,
}: {
  label: string;
  mark: (typeof LOCKED_METHODS)[number]['mark'];
}) {
  return (
    <button
      type="button"
      disabled
      aria-disabled="true"
      className="flex w-full cursor-not-allowed items-center rounded-xl border border-gray-200 bg-white px-4 py-3.5 text-[15px] font-semibold text-gray-400 shadow-sm"
    >
      <span className="flex flex-1 items-center justify-center gap-2 opacity-60">
        <MethodMark mark={mark} />
        {label}
      </span>
      <Lock className="h-3.5 w-3.5 shrink-0" />
    </button>
  );
}

export default function CluchedPaymentEmbed({
  orderNumber,
  email,
  paymentIntent,
}: Props) {
  const navigate = useNavigate();
  const [cardReady, setCardReady] = useState(false);
  const [applePayOpen, setApplePayOpen] = useState(false);
  const [airwallexOpen, setAirwallexOpen] = useState(false);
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

      <button
        type="button"
        aria-expanded={applePayOpen}
        onClick={() => setApplePayOpen((open) => !open)}
        className={`flex w-full items-center justify-center gap-2 rounded-xl border bg-white px-4 py-3.5 text-[15px] font-semibold text-gray-900 shadow-sm ${
          applePayOpen ? 'border-[#5b4dff]' : 'border-gray-200'
        }`}
      >
        <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden="true">
          <path
            fill="currentColor"
            d="M11.2 8.4c0-1.7 1.4-2.5 1.5-2.6-.8-1.2-2.1-1.3-2.5-1.4-1.1-.1-2.1.6-2.6.6s-1.4-.6-2.3-.6c-1.2 0-2.3.7-2.9 1.8-1.2 2.1-.3 5.3.9 7 .6.8 1.3 1.8 2.2 1.7.9 0 1.2-.6 2.3-.6s1.4.6 2.3.6 1.5-.8 2.1-1.7c.7-.9 1-1.8 1-1.9-.1 0-1.9-.7-1.9-2.9zM9.7 3.6c.5-.6.8-1.4.7-2.2-.7 0-1.5.5-2 .1-.5.6-.9 1.4-.8 2.2.8.1 1.6-.4 2.1-.1z"
          />
        </svg>
        Apple Pay
      </button>
      {applePayOpen && (
        <div className="overflow-hidden rounded-xl bg-white shadow-sm">
          <PaymentForm
            publicKey={publicKey}
            paymentIntent={paymentIntent}
            paymentForm={[{ gateways: [{ gatewayName: 'apple_pay' }] }]}
            apiVersion="v202607"
            locale="en"
            saveCardsOnFile="never"
            style={CHECKOUT_STYLE}
            className="w-full"
            containerStyle={{ width: '100%', minHeight: 56 }}
            onPaymentSuccess={() => {
              goToComplete();
            }}
          />
        </div>
      )}

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
        {!cardReady && (
          <div className="flex items-center gap-2 border-b border-gray-100 px-4 py-3 text-sm text-gray-600">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading secure payment form…
          </div>
        )}
        <PaymentForm
          publicKey={publicKey}
          paymentIntent={paymentIntent}
          paymentForm={[{ gateways: [{ gatewayName: 'stripe_embedded' }] }]}
          apiVersion="v202607"
          locale="en"
          saveCardsOnFile="never"
          style={CHECKOUT_STYLE}
          className="w-full"
          containerStyle={{ width: '100%', minHeight: 280 }}
          onLoaded={() => setCardReady(true)}
          onPaymentSuccess={() => {
            goToComplete();
          }}
        />
      </div>

      <LockedMethod label="Google Pay" mark="google" />

      <div className="overflow-hidden rounded-xl bg-white shadow-sm">
        <PaymentForm
          publicKey={publicKey}
          paymentIntent={paymentIntent}
          paymentForm={[{ gateways: [{ gatewayName: 'paypal' }] }]}
          apiVersion="v202607"
          locale="en"
          saveCardsOnFile="never"
          style={CHECKOUT_STYLE}
          className="w-full"
          containerStyle={{ width: '100%', minHeight: 56 }}
          onPaymentSuccess={() => {
            goToComplete();
          }}
        />
      </div>

      <button
        type="button"
        aria-expanded={airwallexOpen}
        onClick={() => setAirwallexOpen((open) => !open)}
        className={`flex w-full items-center justify-center gap-2 rounded-xl border bg-white px-4 py-3.5 text-[15px] font-semibold text-gray-900 shadow-sm ${
          airwallexOpen ? 'border-[#5b4dff]' : 'border-gray-200'
        }`}
      >
        <svg viewBox="0 0 16 16" className="h-4 w-4 text-[#ff4d4f]" aria-hidden="true">
          <path fill="currentColor" d="M2 11.5 8 3l6 8.5H2zm3.1-1.4h5.8L8 6.2 5.1 10.1z" />
        </svg>
        Airwallex
      </button>
      {airwallexOpen && (
        <div className="overflow-hidden rounded-xl bg-white shadow-sm">
          <PaymentForm
            publicKey={publicKey}
            paymentIntent={paymentIntent}
            paymentForm={[{ gateways: [{ gatewayName: 'airwallex_embedded' }] }]}
            apiVersion="v202607"
            locale="en"
            saveCardsOnFile="never"
            style={CHECKOUT_STYLE}
            className="w-full"
            containerStyle={{ width: '100%', minHeight: 220 }}
            onPaymentSuccess={() => {
              goToComplete();
            }}
          />
        </div>
      )}

      <LockedMethod label="Crypto" mark="crypto" />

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
