'use strict';

/**
 * RevMi 2027 — analityka: czyste funkcje (bez bazy), testy w tests/v27.test.js.
 * Dane wejściowe to wyniki agregacji z src/routes/admin-v27.js.
 */

const TZ = 'Europe/Warsaw';
const MONTHS_PL = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];

/** Klucz miesiąca „RRRR-MM” w polskiej strefie czasowej. */
function monthKey(date) {
    const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit' }).formatToParts(new Date(date));
    return `${p.find(x => x.type === 'year').value}-${p.find(x => x.type === 'month').value}`;
}

/** Ostatnie `n` miesięcy (od najstarszego), np. ['2026-01', …, '2026-12']. */
function lastMonths(n, now = new Date()) {
    const [y, m] = monthKey(now).split('-').map(Number);
    const out = [];
    for (let i = n - 1; i >= 0; i--) {
        const d = new Date(Date.UTC(y, m - 1 - i, 1));
        out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
    }
    return out;
}

const round = n => Math.round((Number(n) || 0) * 100) / 100;

/**
 * Łączy przychody i koszty w serię miesięczną (brakujące miesiące = 0).
 * revenue/costs: [{ _id: 'RRRR-MM', total, count? }]
 */
function monthlySeries(keys, revenue = [], costs = []) {
    const r = new Map(revenue.map(x => [x._id, x]));
    const c = new Map(costs.map(x => [x._id, x]));
    return keys.map(k => {
        const rev = round(r.get(k)?.total);
        const cost = round(c.get(k)?.total);
        const [y, m] = k.split('-').map(Number);
        return { month: k, label: MONTHS_PL[m - 1], year: y, revenue: rev, costs: cost, profit: round(rev - cost), count: r.get(k)?.count || 0 };
    });
}

/**
 * Prosta prognoza na kolejne miesiące: średnia z tych samych miesięcy rok wcześniej
 * przeskalowana trendem ostatnich 3 miesięcy r/r (gdy brak danych sprzed roku — średnia z ostatnich 3 mies.).
 */
function forecast(series, ahead = 3) {
    if (!series.length) return [];
    const last3 = series.slice(-3);
    const avg3 = last3.reduce((a, x) => a + x.revenue, 0) / last3.length;
    const yearAgo3 = series.length >= 15 ? series.slice(-15, -12) : [];
    const ya = yearAgo3.reduce((a, x) => a + x.revenue, 0);
    const trend = ya > 0 ? Math.min(2, Math.max(0.5, last3.reduce((a, x) => a + x.revenue, 0) / ya)) : 1;
    const out = [];
    const [ly, lm] = series[series.length - 1].month.split('-').map(Number);
    for (let i = 1; i <= ahead; i++) {
        const d = new Date(Date.UTC(ly, lm - 1 + i, 1));
        const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
        const sameLastYear = series.find(x => x.month === `${d.getUTCFullYear() - 1}-${key.slice(5)}`);
        const base = sameLastYear && sameLastYear.revenue > 0 ? sameLastYear.revenue * trend : avg3;
        out.push({ month: key, label: MONTHS_PL[d.getUTCMonth()], year: d.getUTCFullYear(), revenue: Math.round(base) });
    }
    return out;
}

/** Lejek: liczby etapów + % z poprzedniego etapu i z pierwszego. */
function funnel(steps) {
    const first = steps[0]?.value || 0;
    return steps.map((s, i) => ({
        ...s,
        ofFirst: first ? Math.round((s.value / first) * 1000) / 10 : 0,
        ofPrev: i && steps[i - 1].value ? Math.round((s.value / steps[i - 1].value) * 1000) / 10 : null
    }));
}

/** Zmiana procentowa (null, gdy brak bazy). */
const change = (now, before) => (before > 0 ? Math.round(((now - before) / before) * 1000) / 10 : null);

/** Siatka 7 dni × 24 h z agregatu [{ _id: { d: 1-7 (nd=1), h: 0-23 }, n }] → wiersze pon…nd. */
function heatGrid(rows = []) {
    const grid = Array.from({ length: 7 }, () => Array(24).fill(0));
    for (const r of rows) {
        const d = Number(r._id?.d), h = Number(r._id?.h);
        if (d >= 1 && d <= 7 && h >= 0 && h <= 23) grid[(d + 5) % 7][h] += r.n || 0; // Mongo: 1 = niedziela → wiersz 6
    }
    return grid;
}

/** Średni czas od zgłoszenia do wysłania wyceny (minuty) i odsetek w limicie. */
function quoteTimes(pairs, limitHours = 24) {
    const mins = pairs.map(p => (new Date(p.sent) - new Date(p.created)) / 60000).filter(m => Number.isFinite(m) && m >= 0);
    if (!mins.length) return { avgMinutes: null, withinLimit: null, count: 0 };
    const avg = mins.reduce((a, b) => a + b, 0) / mins.length;
    return { avgMinutes: Math.round(avg), withinLimit: Math.round((mins.filter(m => m <= limitHours * 60).length / mins.length) * 1000) / 10, count: mins.length };
}

module.exports = { TZ, MONTHS_PL, monthKey, lastMonths, monthlySeries, forecast, funnel, change, heatGrid, quoteTimes };
