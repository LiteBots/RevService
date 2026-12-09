'use strict';

/**
 * RevSerwis 2027 — treści strony edytowane w RevMi („Strona i cennik”):
 *  - pasek ogłoszeń na górze strony głównej (tekst, link, daty od–do),
 *  - sekcja „Ile to kosztuje?” (pozycje z ceną „od”, jednostką, dopiskiem, wyróżnieniem i widocznością).
 * Czysta logika (bez bazy) — testy w tests/v27.test.js.
 */

/** Ikony, które można wybrać dla pozycji cennika (Font Awesome 6, styl solid). */
const PRICE_ICONS = [
    'fa-truck-ramp-box', 'fa-house', 'fa-building', 'fa-box-open', 'fa-recycle', 'fa-dolly', 'fa-hammer',
    'fa-van-shuttle', 'fa-couch', 'fa-dumpster', 'fa-trowel-bricks', 'fa-boxes-stacked', 'fa-piano', 'fa-tag'
];
const UNITS = ['zł', 'zł/m²', 'zł/szt.', 'zł/h', 'zł/km'];
const MAX_ITEMS = 12;

/** Domyślnie obie sekcje są WYŁĄCZONE — pojawią się na stronie dopiero po wpisaniu cen i włączeniu w RevMi. */
const DEFAULT_CONTENT = Object.freeze({
    topbar: {
        enabled: false,
        text: 'Wolne terminy w tym tygodniu: Słupsk i okolice',
        linkText: 'Sprawdź i zarezerwuj',
        linkUrl: '/wycena.html',
        from: null,
        to: null
    },
    pricing: {
        enabled: false,
        title: 'Ile to kosztuje?',
        lead: 'Ceny „od” dla Słupska i okolic. Dokładną kwotę podamy po wycenie — obowiązuje cena z wyceny.',
        items: [
            { id: 'p1', icon: 'fa-truck-ramp-box', name: 'Przeprowadzka kawalerki', price: 0, unit: 'zł', note: '2 osoby + bus, lokalnie', highlight: false, visible: true },
            { id: 'p2', icon: 'fa-house', name: 'Przeprowadzka 2–3 pok.', price: 0, unit: 'zł', note: '3 osoby, demontaż mebli', highlight: true, visible: true },
            { id: 'p3', icon: 'fa-box-open', name: 'Opróżnianie mieszkania', price: 0, unit: 'zł', note: 'z wywozem i utylizacją', highlight: false, visible: true },
            { id: 'p4', icon: 'fa-recycle', name: 'Odbiór gabarytu', price: 0, unit: 'zł/szt.', note: 'z wniesieniem z mieszkania', highlight: false, visible: true },
            { id: 'p5', icon: 'fa-dolly', name: 'Transport z wniesieniem', price: 0, unit: 'zł', note: 'do 30 km od Słupska', highlight: false, visible: true },
            { id: 'p6', icon: 'fa-hammer', name: 'Skucie płytek', price: 0, unit: 'zł/m²', note: 'z wywozem gruzu', highlight: false, visible: true }
        ]
    }
});

const clone = o => JSON.parse(JSON.stringify(o));
const text = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const bool = v => v === true || v === 'true' || v === 1 || v === '1' || v === 'on';

/** Link: tylko adres na tej stronie („/wycena.html”, „#cennik”) albo https://. Inaczej pusty. */
function cleanUrl(v) {
    const s = text(v, 300);
    if (!s) return '';
    if (/^\/(?!\/)[^\s<>"']*$/.test(s) || /^#[\w-]*$/.test(s)) return s;
    if (/^https:\/\/[^\s<>"']+$/i.test(s)) return s;
    return '';
}

/** Data „RRRR-MM-DD” albo null. */
function cleanDate(v) {
    if (v === null || v === undefined || v === '') return null;
    const s = String(v).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    const d = new Date(s + 'T00:00:00Z');
    return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : s;
}

function cleanPrice(v) {
    const n = Number(String(v ?? '').replace(',', '.').replace(/[^\d.]/g, ''));
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.min(Math.round(n * 100) / 100, 1_000_000);
}

function cleanItem(raw, i) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const id = text(r.id, 24).replace(/[^\w-]/g, '') || `p${i + 1}`;
    return {
        id,
        icon: PRICE_ICONS.includes(r.icon) ? r.icon : 'fa-tag',
        name: text(r.name, 60),
        price: cleanPrice(r.price),
        unit: UNITS.includes(r.unit) ? r.unit : 'zł',
        note: text(r.note, 80),
        highlight: bool(r.highlight),
        visible: r.visible === undefined ? true : bool(r.visible)
    };
}

/**
 * Sprawdza i porządkuje dane z RevMi. Brakujące pola biorą wartości domyślne.
 * Rzuca błąd z `status = 400`, gdy dane są niespójne (np. data „do” przed „od”).
 */
function sanitizeContent(input = {}) {
    const base = clone(DEFAULT_CONTENT);
    const tb = input.topbar && typeof input.topbar === 'object' ? input.topbar : {};
    const pr = input.pricing && typeof input.pricing === 'object' ? input.pricing : {};
    const fail = msg => { const e = new Error(msg); e.status = 400; throw e; };

    const topbar = {
        enabled: tb.enabled === undefined ? base.topbar.enabled : bool(tb.enabled),
        text: tb.text === undefined ? base.topbar.text : text(tb.text, 140),
        linkText: tb.linkText === undefined ? base.topbar.linkText : text(tb.linkText, 40),
        linkUrl: tb.linkUrl === undefined ? base.topbar.linkUrl : cleanUrl(tb.linkUrl),
        from: cleanDate(tb.from),
        to: cleanDate(tb.to)
    };
    if (topbar.enabled && !topbar.text) fail('Wpisz treść paska albo go wyłącz.');
    if (topbar.from && topbar.to && topbar.to < topbar.from) fail('Data „do” paska nie może być wcześniejsza niż „od”.');
    if (tb.linkUrl && !topbar.linkUrl) fail('Link paska: wpisz adres strony (np. /wycena.html) albo https://…');

    const rawItems = Array.isArray(pr.items) ? pr.items.slice(0, MAX_ITEMS) : base.pricing.items;
    const items = rawItems.map(cleanItem).filter(it => it.name);
    const seen = new Set();
    for (const it of items) { while (seen.has(it.id)) it.id += 'x'; seen.add(it.id); }
    const pricing = {
        enabled: pr.enabled === undefined ? base.pricing.enabled : bool(pr.enabled),
        title: pr.title === undefined ? base.pricing.title : text(pr.title, 60),
        lead: pr.lead === undefined ? base.pricing.lead : text(pr.lead, 220),
        items
    };
    if (pricing.enabled) {
        const shown = items.filter(it => it.visible);
        if (!shown.length) fail('Cennik: włącz przynajmniej jedną pozycję albo wyłącz całą sekcję.');
        const noPrice = shown.find(it => !(it.price > 0));
        if (noPrice) fail(`Cennik: wpisz cenę dla „${noPrice.name}” albo ukryj tę pozycję.`);
        if (!pricing.title) fail('Cennik: wpisz nagłówek sekcji.');
    }
    return { topbar, pricing };
}

/** Łączy zapis z bazy z wartościami domyślnymi (dla starszych / pustych zapisów). */
function withDefaults(saved) {
    if (!saved || typeof saved !== 'object') return clone(DEFAULT_CONTENT);
    try {
        // Sprawdzamy bez wymogów „włączonej” sekcji, a włączenie przepisujemy z zapisu.
        const c = sanitizeContent({ ...saved, pricing: { ...(saved.pricing || {}), enabled: false }, topbar: { ...(saved.topbar || {}), enabled: false } });
        c.topbar.enabled = bool(saved.topbar?.enabled);
        c.pricing.enabled = bool(saved.pricing?.enabled);
        return c;
    } catch {
        return clone(DEFAULT_CONTENT);
    }
}

/** Dzisiejsza data w Polsce „RRRR-MM-DD”. */
const todayPL = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

/** Co widzi strona: pasek tylko w swoim okresie, cennik tylko widoczne pozycje z ceną. */
function publicView(content, now = new Date()) {
    const c = withDefaults(content);
    const day = todayPL(now);
    const tb = c.topbar;
    const topbarOn = tb.enabled && tb.text && (!tb.from || tb.from <= day) && (!tb.to || tb.to >= day);
    const items = c.pricing.items.filter(it => it.visible && it.price > 0);
    return {
        topbar: topbarOn ? { text: tb.text, linkText: tb.linkUrl ? tb.linkText : '', linkUrl: tb.linkUrl } : null,
        pricing: c.pricing.enabled && items.length ? {
            title: c.pricing.title,
            lead: c.pricing.lead,
            items: items.map(({ icon, name, price, unit, note, highlight }) => ({ icon, name, price, unit, note, highlight }))
        } : null
    };
}

module.exports = { DEFAULT_CONTENT, PRICE_ICONS, UNITS, MAX_ITEMS, sanitizeContent, withDefaults, publicView, cleanUrl, cleanDate, todayPL };
