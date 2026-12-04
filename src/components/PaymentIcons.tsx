export const PAYMENT_ICONS = [
  { src: '/payment-icons/visa.png', alt: 'Visa' },
  { src: '/payment-icons/mastercard.png', alt: 'Mastercard' },
  { src: '/payment-icons/amex.png', alt: 'American Express' },
  { src: '/payment-icons/apple-pay.png', alt: 'Apple Pay' },
  { src: '/payment-icons/paypal.png', alt: 'PayPal' },
  { src: '/payment-icons/afterpay.png', alt: 'Afterpay' },
] as const;

type PaymentIconsProps = {
  className?: string;
  /** Decorative copies inside a marquee should not repeat the names. */
  labelled?: boolean;
};

export default function PaymentIcons({ className = '', labelled = true }: PaymentIconsProps) {
  return (
    <ul className={className} aria-label={labelled ? 'Accepted payment methods' : undefined}>
      {PAYMENT_ICONS.map((icon) => (
        <li key={icon.alt}>
          <img src={icon.src} alt={labelled ? icon.alt : ''} width={48} height={32} decoding="async" />
        </li>
      ))}
    </ul>
  );
}
