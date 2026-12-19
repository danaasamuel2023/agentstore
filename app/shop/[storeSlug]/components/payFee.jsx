'use client';
/**
 * The payment fee a customer pays on top of the shop price.
 *
 * The percent comes from the server (the same setting the server charges by),
 * so what we show is what they pay. 0, or no answer, shows no fee.
 */
import { useEffect, useState } from 'react';

const URL = 'https://api.datamartgh.shop/api/v1/agent-stores/pay-options';
const r2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

export function usePayFee(slug) {
  const [percent, setPercent] = useState(0);
  useEffect(() => {
    if (!slug) return undefined;
    let alive = true;
    fetch(`${URL}?slug=${encodeURIComponent(slug)}`)
      .then((r) => r.json())
      .then((j) => { if (alive) setPercent(Number(j?.data?.feePercent) || 0); })
      .catch(() => {});
    return () => { alive = false; };
  }, [slug]);
  return percent;
}

/** { fee, total } for a price, rounded the same way the server does. */
export function withFee(price, percent) {
  const base = r2(price);
  const fee = r2((base * (Number(percent) || 0)) / 100);
  return { fee, total: r2(base + fee) };
}

/** "GH₵6.00 + GH₵0.18 payment fee (3%)", or nothing while there is no fee. */
export function FeeNote({ price, percent, className = '' }) {
  const { fee } = withFee(price, percent);
  if (!(fee > 0)) return null;
  return (
    <p className={className}>
      GH₵{r2(price).toFixed(2)} + GH₵{fee.toFixed(2)} payment fee ({percent}%)
    </p>
  );
}
