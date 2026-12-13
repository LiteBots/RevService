'use strict';

/**
 * RevMi 2027 — Zespoły: czysta logika salda i finansów pracownika (bez bazy — testy w tests/zespoly.test.js).
 *
 * Pozycje salda (PayEntry.kind):
 * - pay       — zarobek (za zlecenie, godziny, akord, dniówkę — kwotę wpisuje zawsze człowiek),
 * - bonus     — premia,
 * - deduction — potrącenie (kwota ujemna),
 * - advance   — zaliczka: pieniądze już wydane pracownikowi, zmniejszają kwotę „do odebrania”.
 *
 * „Zarobione” = zarobki + premie − potrącenia (zaliczka nie zmienia zarobków, tylko to, ile zostało do odebrania).
 * „Do odebrania” = zarobione − zaliczki, tylko z pozycji jeszcze nierozliczonych.
 */

const round2 = v => Math.round((Number(v) || 0) * 100) / 100;
const KINDS = ['pay', 'bonus', 'deduction', 'advance'];
const KIND_LABELS = { pay: 'Zarobek', bonus: 'Premia', deduction: 'Potrącenie', advance: 'Zaliczka' };
const MODES = ['amount', 'hours', 'piece', 'day'];

/** Wartość pozycji dla „zarobione” (potrącenie zawsze ujemne, zaliczka = 0). */
function earnedValue(p) {
    const a = Number(p.amount) || 0;
    if (p.kind === 'advance') return 0;
    if (p.kind === 'deduction') return -Math.abs(a);
    return a;
}
const advanceValue = p => (p.kind === 'advance' ? Math.abs(Number(p.amount) || 0) : 0);

const sumEarned = list => round2(list.reduce((s, p) => s + earnedValue(p), 0));
const sumAdvances = list => round2(list.reduce((s, p) => s + advanceValue(p), 0));

/** Saldo z nierozliczonych pozycji. */
function balance(entries = []) {
    const open = entries.filter(p => !p.settled);
    const earned = sumEarned(open);
    const advances = sumAdvances(open);
    return { earned, advances, toCollect: round2(earned - advances), count: open.length };
}

const startOfDay = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };

/** Zakresy: dziś, tydzień (od poniedziałku), miesiąc, poprzedni miesiąc, rok. */
function ranges(now = new Date()) {
    const today = startOfDay(now);
    const tomorrow = new Date(today); tomorrow.setDate(today.getDate() + 1);
    const weekFrom = new Date(today); weekFrom.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    const weekTo = new Date(weekFrom); weekTo.setDate(weekFrom.getDate() + 7);
    const monthFrom = new Date(today.getFullYear(), today.getMonth(), 1);
    const monthTo = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    const prevFrom = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const yearFrom = new Date(today.getFullYear(), 0, 1);
    const yearTo = new Date(today.getFullYear() + 1, 0, 1);
    return {
        today: { from: today, to: tomorrow },
        week: { from: weekFrom, to: weekTo },
        month: { from: monthFrom, to: monthTo },
        prevMonth: { from: prevFrom, to: monthFrom },
        year: { from: yearFrom, to: yearTo }
    };
}

const inRange = (date, r) => { const t = new Date(date).getTime(); return t >= r.from.getTime() && t < r.to.getTime(); };
const monthKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

/**
 * Podsumowanie finansów pracownika: zarobione dziś / w tygodniu / miesiącu / roku / od początku,
 * do odebrania, wypłacono, wykres 12 miesięcy i lista wypłat (rozliczeń).
 */
function financeSummary(entries = [], now = new Date(), { months = 12 } = {}) {
    const r = ranges(now);
    const earnedIn = range => sumEarned(entries.filter(p => inRange(p.date, range)));
    const series = [];
    for (let i = months - 1; i >= 0; i -= 1) {
        const from = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const to = new Date(from.getFullYear(), from.getMonth() + 1, 1);
        series.push({ key: monthKey(from), earned: earnedIn({ from, to }) });
    }
    const payouts = new Map();
    for (const p of entries) {
        if (!p.settled) continue;
        const key = p.settlement || (p.settledAt ? new Date(p.settledAt).toISOString().slice(0, 10) : 'bez-numeru');
        const row = payouts.get(key) || { settlement: key, at: p.settledAt || p.date, earned: 0, advances: 0, count: 0 };
        row.earned += earnedValue(p);
        row.advances += advanceValue(p);
        row.count += 1;
        if (p.settledAt && new Date(p.settledAt) > new Date(row.at)) row.at = p.settledAt;
        payouts.set(key, row);
    }
    const payoutList = [...payouts.values()]
        .map(x => ({ ...x, earned: round2(x.earned), advances: round2(x.advances), paid: round2(x.earned - x.advances) }))
        .sort((a, b) => new Date(b.at) - new Date(a.at));
    const settled = entries.filter(p => p.settled);
    return {
        today: earnedIn(r.today),
        week: earnedIn(r.week),
        month: earnedIn(r.month),
        prevMonth: earnedIn(r.prevMonth),
        year: earnedIn(r.year),
        all: sumEarned(entries),
        paidOut: round2(sumEarned(settled)),
        balance: balance(entries),
        series,
        payouts: payoutList
    };
}

/**
 * Kwota pozycji z trybu rozliczenia — liczona z liczb wpisanych przez administratora
 * (nie ma automatycznych stawek: każde zlecenie i stanowisko rozlicza się inaczej).
 * mode: amount (kwota), hours (godziny × stawka), piece (akord: ilość × stawka), day (dniówki × stawka).
 */
function rowAmount(row = {}) {
    const num = v => Number(String(v ?? '').replace(',', '.').replace(/\s/g, ''));
    const mode = MODES.includes(row.mode) ? row.mode : 'amount';
    if (mode === 'amount') {
        const a = num(row.amount);
        return Number.isFinite(a) && a > 0 ? { mode, amount: round2(a), label: '' } : null;
    }
    const qty = num(row.qty);
    const rate = num(row.rate);
    if (!Number.isFinite(qty) || !Number.isFinite(rate) || qty <= 0 || rate <= 0) return null;
    const unit = mode === 'hours' ? 'h' : mode === 'day' ? (qty === 1 ? 'dzień' : 'dni') : 'szt.';
    const prefix = mode === 'piece' ? 'akord ' : '';
    const pretty = n => String(round2(n)).replace('.', ',');
    return { mode, amount: round2(qty * rate), label: `${prefix}${pretty(qty)} ${unit} × ${pretty(rate)} zł` };
}

module.exports = { round2, KINDS, KIND_LABELS, MODES, earnedValue, advanceValue, sumEarned, sumAdvances, balance, ranges, financeSummary, rowAmount };
