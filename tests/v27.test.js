'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const SC = require('../lib/site-content');
const AN = require('../lib/analytics-2027');
const roles = require('../lib/v11-input');

/* ---------------- Strona i cennik ---------------- */

test('domyślnie pasek i cennik są wyłączone (nic nie pokazuje się na stronie)', () => {
    const v = SC.publicView(null);
    assert.equal(v.topbar, null);
    assert.equal(v.pricing, null);
});

test('cennik: włączony pokazuje tylko widoczne pozycje z ceną, w kolejności', () => {
    const c = SC.sanitizeContent({
        pricing: { enabled: true, title: 'Ile to kosztuje?', items: [
            { name: 'A', price: '450', unit: 'zł', visible: true, highlight: true, icon: 'fa-house' },
            { name: 'B', price: 0, visible: false },
            { name: 'C', price: '35,5', unit: 'zł/m²', visible: true, icon: '<script>' }
        ] }
    });
    const v = SC.publicView(c);
    assert.deepEqual(v.pricing.items.map(i => i.name), ['A', 'C']);
    assert.equal(v.pricing.items[1].price, 35.5);
    assert.equal(v.pricing.items[1].icon, 'fa-tag');
    assert.equal(v.pricing.items[0].highlight, true);
});

test('cennik: nie da się włączyć z pozycją bez ceny', () => {
    assert.throws(() => SC.sanitizeContent({ pricing: { enabled: true, items: [{ name: 'X', price: 0 }] } }), /wpisz cenę/);
});

test('pasek: pokazuje się tylko w okresie od–do (czas polski)', () => {
    const c = SC.sanitizeContent({ topbar: { enabled: true, text: 'Promo', linkUrl: '/wycena.html', from: '2026-12-10', to: '2026-12-15' } });
    assert.equal(SC.publicView(c, new Date('2026-12-09T12:00:00Z')).topbar, null);
    assert.equal(SC.publicView(c, new Date('2026-12-10T12:00:00Z')).topbar.text, 'Promo');
    assert.equal(SC.publicView(c, new Date('2026-12-15T22:30:00Z')).topbar.text, 'Promo'); // 23:30 15.12 w Polsce
    assert.equal(SC.publicView(c, new Date('2026-12-15T23:30:00Z')).topbar, null); // 0:30 16.12 w Polsce
});

test('pasek: link tylko do tej strony albo https, data do nie przed od', () => {
    assert.equal(SC.cleanUrl('javascript:alert(1)'), '');
    assert.equal(SC.cleanUrl('//evil.pl'), '');
    assert.equal(SC.cleanUrl('/wycena.html?usluga=przeprowadzka'), '/wycena.html?usluga=przeprowadzka');
    assert.equal(SC.cleanUrl('https://revserwis.pl/po-drodze.html'), 'https://revserwis.pl/po-drodze.html');
    assert.throws(() => SC.sanitizeContent({ topbar: { enabled: true, text: 'x', linkUrl: 'javascript:x' } }), /Link paska/);
    assert.throws(() => SC.sanitizeContent({ topbar: { enabled: true, text: 'x', from: '2026-12-10', to: '2026-12-01' } }), /nie może być wcześniejsza/);
});

test('withDefaults zachowuje włączenie i odrzuca śmieci', () => {
    const c = SC.withDefaults({ pricing: { enabled: true, items: [{ name: 'A', price: 100 }] }, topbar: { enabled: 'nie' } });
    assert.equal(c.pricing.enabled, true);
    assert.equal(c.topbar.enabled, false);
    assert.equal(SC.withDefaults('xx').pricing.enabled, false);
});

test('uprawnienia: cennik dla sprzedaży, analityka dla finansów', () => {
    assert.equal(roles.permits('dispatcher', 'PUT', '/v27/strona'), roles.can('dispatcher', 'sales', 'PUT'));
    assert.equal(roles.permits('accountant', 'GET', '/v27/analityka'), roles.can('accountant', 'finance', 'GET'));
    assert.equal(roles.permits('worker', 'PUT', '/v27/strona'), false);
});

/* ---------------- Analityka ---------------- */

test('lastMonths i monthlySeries uzupełniają brakujące miesiące zerami', () => {
    const keys = AN.lastMonths(3, new Date('2026-01-15T12:00:00Z'));
    assert.deepEqual(keys, ['2025-11', '2025-12', '2026-01']);
    const s = AN.monthlySeries(keys, [{ _id: '2025-12', total: 1000, count: 2 }], [{ _id: '2025-12', total: 400 }]);
    assert.equal(s[0].revenue, 0);
    assert.equal(s[1].profit, 600);
    assert.equal(s[2].label, 'sty');
});

test('forecast: 3 kolejne miesiące, bez danych sprzed roku = średnia z 3 ostatnich', () => {
    const keys = AN.lastMonths(3, new Date('2026-12-15T12:00:00Z'));
    const s = AN.monthlySeries(keys, keys.map(k => ({ _id: k, total: 300 })));
    const f = AN.forecast(s, 3);
    assert.deepEqual(f.map(x => x.month), ['2027-01', '2027-02', '2027-03']);
    assert.equal(f[0].revenue, 300);
});

test('funnel liczy procenty, heatGrid układa pon…nd', () => {
    const f = AN.funnel([{ value: 200 }, { value: 100 }, { value: 50 }]);
    assert.equal(f[1].ofFirst, 50);
    assert.equal(f[2].ofPrev, 50);
    const g = AN.heatGrid([{ _id: { d: 2, h: 18 }, n: 3 }, { _id: { d: 1, h: 9 }, n: 1 }]);
    assert.equal(g[0][18], 3); // poniedziałek
    assert.equal(g[6][9], 1);  // niedziela
});

test('quoteTimes: średni czas i odsetek w 24 h', () => {
    const q = AN.quoteTimes([{ created: '2026-12-01T10:00:00Z', sent: '2026-12-01T12:00:00Z' }, { created: '2026-12-01T10:00:00Z', sent: '2026-12-03T10:00:00Z' }]);
    assert.equal(q.avgMinutes, (120 + 2880) / 2);
    assert.equal(q.withinLimit, 50);
});

/* ---------------- Strona główna 2027 i RevMi ---------------- */

test('2027: strona główna z nowego szablonu, bez linków do panelu klienta, skrypty bez błędów składni', () => {
    const fs = require('fs');
    const path = require('path');
    const vm = require('vm');
    const pub = path.join(__dirname, '..', 'Public');
    const index = fs.readFileSync(path.join(pub, 'index.html'), 'utf8');
    assert.ok(index.includes('/assets/home27.js') && index.includes('/assets/home27.css'));
    assert.ok(index.includes('id="topbar"') && index.includes('id="cennik"'), 'pasek i cennik sterowane z RevMi');
    assert.ok(!index.includes('{{'), 'szablon w pełni wypełniony');
    assert.ok(index.includes('"@type":"FAQPage"') || index.includes('FAQPage'), 'FAQ w danych strukturalnych');
    for (const f of ['index.html', 'przeprowadzki.html', 'kontakt.html']) assert.ok(!fs.readFileSync(path.join(pub, f), 'utf8').includes('href="/konto"'), 'bez linku do panelu klienta: ' + f);
    assert.ok(fs.existsSync(path.join(pub, 'konto.html')), '/konto działa dalej dla linków z SMS');
    for (const f of ['assets/home27.js', 'revmi/app-v27.js', 'revmi/app-main.js']) new vm.Script(fs.readFileSync(path.join(pub, f), 'utf8'));
    const revmi = fs.readFileSync(path.join(pub, 'revmi', 'index.html'), 'utf8');
    assert.ok(revmi.indexOf('app-v27.js') > 0 && revmi.indexOf('app-v27.js') < revmi.indexOf('app-main.js'), 'moduł 2027 ładowany przed app-main');
});
