'use client';

/**
 * Social media — followers, likes, views and reactions, bought as a guest.
 *
 * Step 1 is a card per platform with its logo. Tapping one lists that
 * platform's services and prices (per 1,000). The buyer pastes a link, picks
 * how many, pays by MoMo/card, and comes back here with ?reference= to see
 * the order. Nothing is placed until the payment is confirmed server-side; if
 * the provider refuses or cancels, the money goes back automatically.
 *
 * Availability is a platform switch, so the server decides (`available`).
 */

import { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Loader2, AlertCircle, ArrowLeft, ChevronRight, Search, X, Link2, ShieldCheck, RefreshCw, Globe,
} from 'lucide-react';
import { BRAND_PATHS } from '../components/brandPaths';
import { usePayFee, withFee, FeeNote } from '../components/payFee';

const API_BASE = 'https://api.datamartgh.shop/api/v1/agent-stores';

const PLATFORMS = [
  { key: 'tiktok', label: 'TikTok', color: '#000000', match: /tiktok/i, hint: 'https://www.tiktok.com/@you/video/…' },
  { key: 'instagram', label: 'Instagram', color: '#E4405F', bg: 'linear-gradient(45deg,#F58529,#DD2A7B 50%,#8134AF 80%,#515BD4)', match: /instagram/i, hint: 'https://www.instagram.com/p/…' },
  { key: 'facebook', label: 'Facebook', color: '#0866FF', match: /facebook/i, hint: 'https://www.facebook.com/…' },
  { key: 'whatsapp', label: 'WhatsApp', color: '#25D366', match: /whatsapp/i, hint: 'https://whatsapp.com/channel/…' },
  { key: 'telegram', label: 'Telegram', color: '#26A5E4', match: /telegram/i, hint: 'https://t.me/yourchannel' },
  { key: 'youtube', label: 'YouTube', color: '#FF0000', match: /youtube/i, hint: 'https://www.youtube.com/watch?v=…' },
  { key: 'x', label: 'X (Twitter)', color: '#000000', match: /twitter|\bx\b/i, hint: 'https://x.com/you/status/…' },
  { key: 'threads', label: 'Threads', color: '#000000', match: /threads/i, hint: 'https://www.threads.net/@you/post/…' },
  { key: 'snapchat', label: 'Snapchat', color: '#FFFC00', fg: '#000000', match: /snapchat/i, hint: 'https://www.snapchat.com/add/…' },
  { key: 'spotify', label: 'Spotify', color: '#1DB954', match: /spotify/i, hint: 'https://open.spotify.com/…' },
  { key: 'linkedin', label: 'LinkedIn', color: '#0A66C2', match: /linkedin/i, hint: 'https://www.linkedin.com/…' },
  { key: 'discord', label: 'Discord', color: '#5865F2', match: /discord/i, hint: 'https://discord.gg/…' },
  { key: 'twitch', label: 'Twitch', color: '#9146FF', match: /twitch/i, hint: 'https://www.twitch.tv/…' },
];
const OTHER = { key: 'other', label: 'Other', color: '#64748B', hint: 'https://…' };

const platformOf = (s) =>
  PLATFORMS.find((p) => p.match.test(s.category)) || PLATFORMS.find((p) => p.match.test(s.name)) || OTHER;

const decode = (s = '') =>
  String(s).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'");

const cedis = (n) => `GH₵${Number(n || 0).toFixed(2)}`;
const num = (n) => Number(n || 0).toLocaleString('en-GH');
const round2 = (n) => Math.round(Number(n) * 100) / 100;

const STATUS = {
  awaiting_payment: 'Waiting for payment',
  placing: 'Placing your order',
  pending: 'Queued — starting soon',
  processing: 'Starting',
  'in progress': 'In progress',
  completed: 'Delivered',
  partial: 'Part delivered',
  cancelled: 'Cancelled',
  error: 'Could not be placed',
  abandoned: 'Not paid',
};

function Mark({ p, size = 40 }) {
  const d = BRAND_PATHS[p.key];
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center"
      style={{ background: p.bg || p.color, color: p.fg || '#fff', width: size, height: size, borderRadius: size * 0.28 }}
      aria-hidden
    >
      {d ? (
        <svg viewBox="0 0 24 24" fill="currentColor" style={{ width: size * 0.55, height: size * 0.55 }}><path d={d} /></svg>
      ) : (
        <Globe style={{ width: size * 0.55, height: size * 0.55 }} />
      )}
    </span>
  );
}

export default function SocialPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const slug = params.storeSlug;

  const [services, setServices] = useState(null); // null = loading
  const [available, setAvailable] = useState(true);
  const [minOrder, setMinOrder] = useState(1);
  const [loadError, setLoadError] = useState('');

  const [platform, setPlatform] = useState(null);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState(null);
  const [link, setLink] = useState('');
  const [qty, setQty] = useState('');
  const [comments, setComments] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [order, setOrder] = useState(null);
  const [checking, setChecking] = useState(false);

  /* catalogue */
  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const r = await fetch(`${API_BASE}/stores/${slug}/social`);
        const j = await r.json();
        if (dead) return;
        if (j.status === 'success') {
          setAvailable(!!j.data.available);
          setMinOrder(j.data.limits?.minOrderAmount || 1);
          setServices((j.data.services || []).map((s) => {
            const name = decode(s.name);
            const category = decode(s.category);
            return { ...s, name, category, platform: platformOf({ name, category }) };
          }));
        } else {
          setServices([]);
        }
      } catch {
        if (!dead) { setServices([]); setLoadError('We could not load the services. Check your connection and try again.'); }
      }
    })();
    return () => { dead = true; };
  }, [slug]);

  /* returning from payment */
  const confirm = useCallback(async (reference) => {
    setChecking(true);
    try {
      const r = await fetch(`${API_BASE}/stores/${slug}/social/verify`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reference }),
      });
      const j = await r.json();
      if (j.data) setOrder(j.data);
      else setOrder({ reference, status: 'unknown', message: j.message });
    } catch {
      setOrder({ reference, status: 'unknown', message: 'We could not reach the server.' });
    } finally {
      setChecking(false);
    }
  }, [slug]);

  const refresh = useCallback(async () => {
    if (!order?.reference) return;
    setChecking(true);
    try {
      const r = await fetch(`${API_BASE}/stores/${slug}/social/order/${encodeURIComponent(order.reference)}`);
      const j = await r.json();
      if (j.data) setOrder(j.data);
    } catch { /* keep what we have */ } finally {
      setChecking(false);
    }
  }, [slug, order?.reference]);

  useEffect(() => {
    const ref = searchParams.get('reference') || searchParams.get('trxref');
    if (ref) confirm(ref);
  }, [searchParams, confirm]);

  /* derived */
  const platforms = useMemo(() => {
    const by = new Map();
    for (const s of services || []) {
      const k = s.platform.key;
      if (!by.has(k)) by.set(k, { ...s.platform, count: 0, from: Infinity });
      const e = by.get(k);
      e.count += 1;
      e.from = Math.min(e.from, s.price);
    }
    return [...PLATFORMS, OTHER].filter((p) => by.has(p.key)).map((p) => by.get(p.key));
  }, [services]);

  const active = platforms.find((p) => p.key === platform) || OTHER;

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (services || [])
      .filter((s) => (platform ? s.platform.key === platform : !!q))
      .filter((s) => !q || `${s.name} ${s.category}`.toLowerCase().includes(q))
      .sort((a, b) => a.category.localeCompare(b.category) || a.price - b.price);
  }, [services, platform, query]);

  const isComments = picked?.type === 'Custom Comments';
  const commentLines = comments.split('\n').map((c) => c.trim()).filter(Boolean);
  const quantity = isComments ? commentLines.length : parseInt(qty, 10) || 0;
  const total = picked ? round2((quantity / 1000) * picked.price) : 0;
  const feePercent = usePayFee(params.storeSlug);
  const payTotal = withFee(total, feePercent).total;

  const choose = (s) => {
    setPicked(s);
    setQty(String(Math.max(s.min, Math.min(1000, s.max))));
    setError('');
    setTimeout(() => document.getElementById('social-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40);
  };

  const openPlatform = (k) => { setPlatform(k); setQuery(''); setPicked(null); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const back = () => { setPlatform(null); setQuery(''); setPicked(null); };

  const pay = async (e) => {
    e.preventDefault();
    setError('');
    if (!picked) return setError('Choose a service first.');
    if (!/^https?:\/\/\S+$/i.test(link.trim())) return setError('Paste the full link, starting with https://');
    if (quantity < picked.min || quantity > picked.max) return setError(`Choose between ${num(picked.min)} and ${num(picked.max)}.`);
    if (total < minOrder) return setError(`Orders start from ${cedis(minOrder)}. Choose a bigger amount.`);
    if (!/^(0\d{9}|233\d{9})$/.test(phone.replace(/\s/g, ''))) return setError('Enter a valid Ghana phone number, e.g. 024 123 4567.');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter a valid email address.');

    setBusy(true);
    try {
      const r = await fetch(`${API_BASE}/stores/${slug}/social/initialize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceId: picked.serviceId,
          link: link.trim(),
          quantity,
          ...(isComments ? { comments: commentLines } : {}),
          customerPhone: phone.replace(/\s/g, ''),
          customerEmail: email.trim().toLowerCase(),
          callbackUrl: `${window.location.origin}/shop/${slug}/social`,
        }),
      });
      const j = await r.json();
      if (j.status === 'success' && j.data?.authorizationUrl) {
        window.location.href = j.data.authorizationUrl;
        return;
      }
      setError(j.message || 'We could not start the payment. Please try again.');
    } catch {
      setError('We could not reach the server. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  /* ======================= order result ======================= */
  if (checking && !order) {
    return (
      <main className="mx-auto w-full max-w-2xl px-4 py-16 text-center text-[14px] text-ink-3">
        <Loader2 className="mx-auto mb-3 h-5 w-5 animate-spin" /> Confirming your payment…
      </main>
    );
  }

  if (order) {
    const bad = ['cancelled', 'error', 'abandoned', 'unknown'].includes(order.status);
    const pct = order.quantity ? Math.round(((order.delivered || 0) / order.quantity) * 100) : 0;
    return (
      <main className="mx-auto w-full max-w-2xl px-4 py-10">
        <Link href={`/shop/${slug}/social`} onClick={() => setOrder(null)} className="mb-6 inline-flex items-center gap-1.5 text-[13px] text-ink-3 hover:text-ink">
          <ArrowLeft className="h-4 w-4" /> Social media
        </Link>
        <div className={`mb-2 flex items-center gap-2 text-[13px] ${bad ? 'text-bad' : 'text-ok'}`}>
          {bad ? <AlertCircle className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
          {STATUS[order.status] || order.message || 'Order status'}
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{order.service ? decode(order.service) : 'Your order'}</h1>
        {order.link && <p className="mt-1 truncate text-[14px] text-ink-3">{order.link}</p>}

        {order.quantity > 0 && (
          <div className="mt-6 rounded-xl border border-hairline p-4">
            <div className="h-2 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--ink,#000)_8%,transparent)]">
              <div className="h-full rounded-full" style={{ width: `${order.status === 'completed' ? 100 : pct}%`, background: 'var(--brand)' }} />
            </div>
            <div className="mt-2 flex justify-between text-[13px] text-ink-3">
              <span className="num">{num(order.delivered || 0)} of {num(order.quantity)} delivered</span>
              <span className="num">{cedis(order.amount)}</span>
            </div>
          </div>
        )}

        {order.refunded > 0 && (
          <p className="mt-4 rounded-xl border border-hairline p-4 text-[14px] text-ink-3">
            {cedis(order.refunded)} is being refunded to the number or card you paid with. It can take a few days to show.
          </p>
        )}
        {order.status === 'awaiting_payment' && (
          <p className="mt-4 text-[14px] text-ink-3">We haven’t received the payment yet. If you paid, wait a minute and refresh.</p>
        )}
        {!bad && order.status !== 'completed' && order.status !== 'awaiting_payment' && (
          <p className="mt-4 text-[14px] text-ink-3">Most orders start within minutes. Keep this page or note your reference to check later.</p>
        )}

        <div className="mt-6 flex items-center justify-between gap-3 rounded-xl border border-hairline p-4">
          <div>
            <div className="eyebrow">Reference</div>
            <div className="num mt-1 select-all font-semibold text-ink">{order.reference}</div>
          </div>
          <button type="button" onClick={refresh} disabled={checking} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-3 hover:text-ink disabled:opacity-50">
            <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </main>
    );
  }

  /* ======================= catalogue ======================= */
  if (services === null) {
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-16 text-center text-[14px] text-ink-3">
        <Loader2 className="mx-auto h-5 w-5 animate-spin" />
      </main>
    );
  }

  if (!available || services.length === 0) {
    return (
      <main className="mx-auto w-full max-w-2xl px-4 py-16 text-center">
        <h1 className="text-xl font-semibold text-ink">Social media is restocking</h1>
        <p className="mt-2 text-[14px] text-ink-3">{loadError || 'Please check back a little later.'}</p>
        <Link href={`/shop/${slug}`} className="btn-brand mt-6 inline-flex">Back to the shop</Link>
      </main>
    );
  }

  const searchBox = (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-4" />
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={platform ? `Search ${active.label}` : 'Search followers, likes, views…'}
        className="w-full rounded-lg border border-hairline bg-transparent py-2.5 pl-9 pr-9 text-[14px] text-ink outline-none focus:border-[var(--brand)]"
      />
      {query && (
        <button type="button" onClick={() => setQuery('')} aria-label="Clear" className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-4">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );

  // Step 1 — platform cards
  if (!platform && !query.trim()) {
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-10">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Social media</h1>
        <p className="mt-1 text-[14px] text-ink-3">Followers, likes, views and more for your pages. Pick a platform to see prices.</p>
        <div className="mt-6">{searchBox}</div>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-4">
          {platforms.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => openPlatform(p.key)}
              className="group rounded-2xl border border-hairline p-4 text-left transition hover:-translate-y-0.5 hover:border-[var(--brand)] md:p-5"
            >
              <div className="flex items-start justify-between">
                <Mark p={p} size={48} />
                <ChevronRight className="h-4 w-4 text-ink-4 transition-transform group-hover:translate-x-0.5" />
              </div>
              <div className="mt-4 font-semibold text-ink">{p.label}</div>
              <div className="mt-3 flex items-baseline justify-between gap-2 border-t border-hairline pt-3 text-[12px]">
                <span className="text-ink-4">{p.count} service{p.count === 1 ? '' : 's'}</span>
                <span className="text-ink-3">from <span className="num font-semibold text-ink">{cedis(p.from)}</span></span>
              </div>
            </button>
          ))}
        </div>
        <p className="mt-5 text-[12px] text-ink-4">Prices are per 1,000. Your account or post must be public.</p>
      </main>
    );
  }

  // Step 2 — services + form
  const grouped = list.reduce((acc, s) => { (acc[s.category] = acc[s.category] || []).push(s); return acc; }, {});
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      <button type="button" onClick={back} className="mb-5 inline-flex items-center gap-1.5 text-[13px] text-ink-3 hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> All platforms
      </button>

      {platform && (
        <div className="mb-5 flex items-center gap-3">
          <Mark p={active} size={44} />
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-ink">{active.label}</h1>
            <p className="text-[13px] text-ink-3">Prices per 1,000</p>
          </div>
        </div>
      )}

      {searchBox}

      <div className="mt-5 space-y-6">
        {Object.keys(grouped).length === 0 && <p className="text-[14px] text-ink-3">Nothing matches “{query}”.</p>}
        {Object.entries(grouped).map(([cat, items]) => (
          <section key={cat}>
            <div className="eyebrow mb-2">{cat}</div>
            <div className="space-y-2">
              {items.map((s) => {
                const on = picked?.serviceId === s.serviceId;
                return (
                  <button
                    key={s.serviceId}
                    type="button"
                    onClick={() => choose(s)}
                    className={`flex w-full items-center gap-3 rounded-xl border p-3.5 text-left transition-colors ${on ? 'border-[var(--brand)]' : 'border-hairline hover:border-[color-mix(in_srgb,var(--brand)_50%,transparent)]'}`}
                  >
                    <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${on ? 'border-[var(--brand)]' : 'border-hairline'}`}>
                      {on && <span className="h-2 w-2 rounded-full" style={{ background: 'var(--brand)' }} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-medium leading-snug text-ink">{s.name}</span>
                      <span className="block text-[12px] text-ink-4">{num(s.min)} – {num(s.max)}{s.refill ? ' · refill' : ''}</span>
                    </span>
                    <span className="num shrink-0 text-right font-semibold text-ink">{cedis(s.price)}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {picked && (
        <form id="social-form" onSubmit={pay} className="mt-8 scroll-mt-6 space-y-4 rounded-2xl border border-hairline p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <Mark p={picked.platform} size={32} />
            <div className="min-w-0">
              <div className="text-[12px] text-ink-4">{picked.category}</div>
              <div className="font-semibold text-ink">{picked.name}</div>
            </div>
          </div>

          <div>
            <label className="eyebrow mb-1.5 block">Link</label>
            <div className="relative">
              <Link2 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-4" />
              <input
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder={picked.platform.hint}
                inputMode="url"
                autoCapitalize="off"
                autoCorrect="off"
                className="w-full rounded-lg border border-hairline bg-transparent py-2.5 pl-9 pr-3 text-[14px] text-ink outline-none focus:border-[var(--brand)]"
              />
            </div>
            <p className="mt-1 text-[12px] text-ink-4">The post, page or channel. It must be public.</p>
          </div>

          {isComments ? (
            <div>
              <label className="eyebrow mb-1.5 block">Comments (one per line)</label>
              <textarea value={comments} onChange={(e) => setComments(e.target.value)} rows={5}
                className="w-full rounded-lg border border-hairline bg-transparent px-3 py-2.5 text-[14px] text-ink outline-none focus:border-[var(--brand)]" />
              <p className="mt-1 text-[12px] text-ink-4">{commentLines.length} comments · at least {num(picked.min)}</p>
            </div>
          ) : (
            <div>
              <label className="eyebrow mb-1.5 block">How many</label>
              <input value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))} inputMode="numeric"
                className="num w-full rounded-lg border border-hairline bg-transparent px-3 py-2.5 text-[14px] text-ink outline-none focus:border-[var(--brand)]" />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[...new Set([picked.min, 500, 1000, 2500, 5000, 10000])].filter((n) => n >= picked.min && n <= picked.max).slice(0, 6).map((n) => (
                  <button key={n} type="button" onClick={() => setQty(String(n))}
                    className={`num rounded-full border px-2.5 py-1 text-[12px] ${quantity === n ? 'border-[var(--brand)] text-ink' : 'border-hairline text-ink-3'}`}>
                    {num(n)}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[12px] text-ink-4">Between {num(picked.min)} and {num(picked.max)}</p>
            </div>
          )}

          <Input label="Phone number" value={phone} onChange={setPhone} placeholder="024 123 4567" inputMode="tel" autoComplete="tel" />
          <Input label="Email" value={email} onChange={setEmail} placeholder="you@example.com" type="email" autoComplete="email" hint="Your payment receipt goes here." />

          <div className="flex items-center justify-between rounded-xl border border-hairline p-4">
            <div>
              <span className="text-[14px] text-ink-3">Total</span>
              <FeeNote price={total} percent={feePercent} className="text-[12px] text-ink-4" />
            </div>
            <span className="num text-lg font-semibold text-ink">{cedis(payTotal)}</span>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-hairline bg-[color-mix(in_srgb,var(--bad)_8%,transparent)] p-3 text-[13px] text-bad">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
            </div>
          )}

          <button type="submit" disabled={busy} className="btn-brand w-full">
            {busy ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : `Pay ${cedis(payTotal)}`}
          </button>
          <p className="text-center text-[12px] text-ink-4">If the order can’t be delivered, your money is refunded automatically.</p>
        </form>
      )}
    </main>
  );
}

function Input({ label, value, onChange, hint, ...rest }) {
  return (
    <div>
      <label className="eyebrow mb-1.5 block">{label}</label>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-hairline bg-transparent px-3 py-2.5 text-[14px] text-ink outline-none focus:border-[var(--brand)]"
        {...rest}
      />
      {hint && <p className="mt-1 text-[12px] text-ink-4">{hint}</p>}
    </div>
  );
}
