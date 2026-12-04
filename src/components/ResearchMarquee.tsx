import { useEffect, useRef, useState, type CSSProperties } from 'react';
import PaymentIcons from '@/components/PaymentIcons';

const SEPARATOR = '\u00A0·\u00A0';

type ResearchMarqueeProps = {
  text: string;
  className?: string;
  /** When true, the banner is decorative only (e.g. admin preview). */
  decorative?: boolean;
  /** Repeat the shop payment icons inside each scrolling segment. */
  paymentIcons?: boolean;
};

/**
 * Seamless infinite horizontal marquee. The loop distance is the rendered
 * width of one segment, measured after the icons have decoded, so the repeat
 * meets the next copy with no jump.
 */
export default function ResearchMarquee({
  text,
  className = '',
  decorative = false,
  paymentIcons = false,
}: ResearchMarqueeProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const itemRef = useRef<HTMLSpanElement>(null);
  const [copyCount, setCopyCount] = useState(4);
  const [shiftPx, setShiftPx] = useState(0);
  const [durationSec, setDurationSec] = useState(24);

  const trimmed = text.trim();
  const segment = trimmed ? `${trimmed}${SEPARATOR}` : '';

  useEffect(() => {
    if (!segment) return;

    const container = containerRef.current;
    const item = itemRef.current;
    if (!container || !item) return;

    let cancelled = false;

    const update = async () => {
      const images = [...item.querySelectorAll('img')];
      await Promise.all(
        images.map((img) =>
          img.decode().catch(() => {
            /* a missing icon should not stop the loop */
          }),
        ),
      );
      if (cancelled) return;

      const segmentWidth = item.getBoundingClientRect().width;
      const containerWidth = container.getBoundingClientRect().width;
      if (segmentWidth <= 0 || containerWidth <= 0) return;

      setShiftPx((prev) => (Math.abs(prev - segmentWidth) < 0.5 ? prev : segmentWidth));
      setCopyCount((prev) => {
        const next = Math.max(4, Math.ceil(containerWidth / segmentWidth) + 2);
        return prev === next ? prev : next;
      });
      setDurationSec((prev) => {
        const next = Math.max(16, segmentWidth / 48);
        return Math.abs(prev - next) < 0.25 ? prev : next;
      });
    };

    void update();

    const ro = new ResizeObserver(() => {
      void update();
    });
    ro.observe(container);
    ro.observe(item);

    return () => {
      cancelled = true;
      ro.disconnect();
    };
  }, [segment, paymentIcons]);

  if (!trimmed) return null;

  const ready = shiftPx > 0;
  const trackStyle = {
    '--marquee-shift': `${shiftPx}px`,
    '--marquee-duration': `${durationSec}s`,
  } as CSSProperties;

  return (
    <div
      ref={containerRef}
      className={`catalog-research-marquee ${className}`.trim()}
      {...(decorative ? { 'aria-hidden': true } : { 'aria-label': trimmed })}
    >
      <div
        className={`catalog-research-marquee-track${ready ? ' catalog-research-marquee-track--ready' : ''}`}
        style={ready ? trackStyle : undefined}
      >
        {Array.from({ length: copyCount }).map((_, i) => (
          <span
            key={i}
            ref={i === 0 ? itemRef : undefined}
            className="catalog-research-marquee-item"
            aria-hidden={decorative || i > 0 ? true : undefined}
          >
            {paymentIcons ? <PaymentIcons className="catalog-research-marquee-pays" labelled={false} /> : null}
            {segment}
          </span>
        ))}
      </div>
    </div>
  );
}
