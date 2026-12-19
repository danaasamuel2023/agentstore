'use client';
/**
 * Warns before payment when MTN refused this number on a recent order: a new
 * order would most likely be refunded again. The buyer can still continue by
 * ticking the box. A slow or failed lookup never stops a sale.
 */
import { useEffect, useState } from 'react';

const URL = 'https://api.datamartgh.shop/api/verify-number/public/recent-refusal';

export function useRefusedNumber(phone, network = 'YELLO') {
  const clean = String(phone || '').replace(/\D/g, '').replace(/^233(?=\d{9}$)/, '0');
  const ask = network === 'YELLO' && /^0\d{9}$/.test(clean) ? clean : '';
  const [answer, setAnswer] = useState({ phone: '', refused: false });
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    setAccepted(false);
    if (!ask) return undefined;
    let alive = true;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 3000);
    fetch(`${URL}?phone=${ask}`, { signal: ctl.signal })
      .then((r) => r.json())
      .then((j) => { if (alive) setAnswer({ phone: ask, refused: j?.refused === true }); })
      .catch(() => { if (alive) setAnswer({ phone: ask, refused: false }); })
      .finally(() => clearTimeout(timer));
    return () => { alive = false; clearTimeout(timer); ctl.abort(); };
  }, [ask]);

  const checking = !!ask && answer.phone !== ask;
  const refused = !!ask && !checking && answer.refused;
  // hold: keep the pay button off while checking (3s at most) or until ticked
  return { refused, accepted, setAccepted, hold: checking || (refused && !accepted) };
}

export function RefusedNote({ state }) {
  if (!state.refused) return null;
  return (
    <div role="alert" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-left text-amber-900">
      <p className="text-[13px] font-semibold leading-snug">
        MTN refused this number recently. A new order will most likely be refunded again. Please use another MTN number.
      </p>
      <label className="mt-2 flex cursor-pointer items-center gap-2 text-[13px] font-medium">
        <input type="checkbox" checked={state.accepted} onChange={(e) => state.setAccepted(e.target.checked)} className="h-4 w-4 accent-amber-600" />
        I understand, continue anyway
      </label>
    </div>
  );
}
