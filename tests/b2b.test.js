'use strict';

/* 17.0 — podstrony dla firm: usługi B2B, branże, strony lokalne, formularz, linki. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const seo = require('../lib/seo');
const { validateContact } = require('../lib/contact-input');

const root = path.join(__dirname, '..');
const pub = path.join(root, 'Public');
const U = require('../scripts/site-v13/b2b-uslugi.json');
const B = require('../scripts/site-v13/b2b-branze.json').industries;
const cityFiles = U.services.filter(s => s.cities).flatMap(s => U.cities.map(k => `${s.slug}-${k}.html`));
const all = [...U.services.map(s => `${s.slug}.html`), ...B.map(b => `${b.slug}.html`), ...cityFiles];
const main = html => html.split('<main id="tresc">')[1].split('</main>')[0];

test('17.0: 8 usług, 18 branż i 24 strony lokalne z unikalnym tytułem i opisem', () => {
    assert.deepEqual([U.services.length, B.length, cityFiles.length], [8, 18, 24]);
    const titles = new Set(), descs = new Set();
    for (const f of all) {
        const html = seo.render('/' + f, {});
        assert.ok(html, f);
        titles.add(html.match(/<title>([^<]*)/)[1]);
        descs.add(html.match(/name="description" content="([^"]*)/)[1]);
        assert.ok(!/\{\{|undefined/.test(html), f);
        assert.equal((html.match(/aria-current="page"/g) || []).length, 1, 'jedna pozycja menu ' + f);
        assert.match(html, /<a href="\/dla-firm\.html" aria-current="page">/);
    }
    assert.equal(titles.size, all.length);
    assert.equal(descs.size, all.length);
});

test('17.0: linki wewnętrzne na stronach B2B i statycznych prowadzą do istniejących stron', () => {
    const known = f => f === '' || fs.existsSync(path.join(pub, f)) || seo.resolve('/' + f);
    const pages = [...all.map(f => [f, seo.render('/' + f, {})]), ...['dla-firm.html', 'index.html', 'kontakt.html'].map(f => [f, fs.readFileSync(path.join(pub, f), 'utf8')]), ['przeprowadzka-biura.html', seo.render('/przeprowadzka-biura.html', {})], ['uslugi-slupsk.html', seo.render('/uslugi-slupsk.html', {})]];
    for (const [f, html] of pages) {
        for (const [, href] of html.matchAll(/href="\/([^"#?]*)[^"]*"/g)) assert.ok(known(href), `${f} → /${href}`);
    }
});

test('17.0: strony lokalne tej samej usługi nie są kopiami', () => {
    const sh = f => { const w = main(seo.render('/' + f, {})).replace(/<[^>]+>/g, ' ').toLowerCase().split(/\s+/); const s = new Set(); for (let i = 0; i + 5 <= w.length; i++) s.add(w.slice(i, i + 5).join(' ')); return s; };
    for (const s of U.services.filter(x => x.cities)) {
        const T = U.cities.map(k => sh(`${s.slug}-${k}.html`));
        let sum = 0, n = 0;
        for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { sum += [...T[i]].filter(x => T[j].has(x)).length / Math.min(T[i].size, T[j].size); n++; }
        assert.ok(sum / n < 0.5, `${s.slug}: ${(sum / n).toFixed(2)}`);
    }
});

test('17.0: strona „Dla firm” pokazuje całą ofertę i ten sam formularz co podstrony', () => {
    const html = fs.readFileSync(path.join(pub, 'dla-firm.html'), 'utf8');
    for (const x of [...U.services, ...B]) assert.ok(html.includes(`href="/${x.slug}.html"`), x.slug);
    for (const s of U.services) assert.ok(html.includes(`data-slug="${s.slug}"`), 'formularz: ' + s.slug);
    assert.ok(html.includes('data-b2b'));
    assert.match(seo.render('/rozladunek-tirow.html', {}), /<option data-slug="rozladunek-tirow" selected>/);
    assert.ok(fs.existsSync(path.join(pub, 'oferta-revserwis-dla-firm.pdf')));
});

test('17.0: sitemap, frazy i zapytanie z działem RevB2B', () => {
    const xml = seo.sitemapXml(fs.readdirSync(pub), '2026-12-29');
    for (const f of all) assert.ok(xml.includes(`/${f}</loc>`), f);
    const kw = seo.keywordRows().map(r => r[0].toLowerCase());
    for (const k of ['rozładunek tirów', 'przeładunek tir', 'rozładunek tirów Słupsk', 'wniesienie płyt g-k', 'montaż mebli hotelowych']) assert.ok(kw.includes(k.toLowerCase()), k);
    const m = validateContact({ kind: 'company', name: 'Jan Test', company: 'Firma', email: 'a@b.pl', message: 'Usługa: Rozładunek tirów i kontenerów\n\nStrona: /rozladunek-tirow.html', topic: 'Współpraca B2B', division: 'revb2b', consent: true, requestId: 'abcdefghijklmnop1234' });
    assert.deepEqual([m.topic, m.division], ['Współpraca B2B', 'revb2b']);
});

test('17.0: stare adresy (301) prowadzą do istniejących stron, a dolny pasek do formularza B2B', () => {
    const src = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
    const map = src.match(/const V13_REDIRECTS = \{([\s\S]*?)\};/)[1];
    for (const [, from, to] of map.matchAll(/'([^']+)': '([^']*)'/g)) {
        assert.ok(to === '' || fs.existsSync(path.join(pub, to)) || seo.resolve('/' + to), `${from} → ${to}`);
        assert.ok(!all.includes(from), 'przekierowanie zasłania stronę ' + from);
    }
    assert.match(seo.render('/dla-gastronomii.html', {}), /<a class="q" href="#zapytanie">/);
    assert.match(seo.render('/montaz-dla-firm-gdynia.html', {}), /<a class="q" href="\/dla-firm\.html#zapytanie">/);
    assert.match(fs.readFileSync(path.join(pub, 'dla-firm.html'), 'utf8'), /<a class="q" href="#zapytanie">/);
});
