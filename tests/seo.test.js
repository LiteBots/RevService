'use strict';

/* 15.0 — strony lokalnego SEO generowane przez serwer (lib/seo): usługa × miasto, rzeczy, gminy, sitemap. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const seo = require('../lib/seo');

const pub = path.join(__dirname, '..', 'Public');
const things = require('../scripts/site-v13/things.json');
const places = require('../scripts/site-v13/places.json').places;
const cities = require('../scripts/site-v13/cities.json');

const main = html => html.split('<main id="tresc">')[1].split('</main>')[0];
const text = html => main(html).replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ').trim();
function overlap(a, b) {
    const sh = t => { const w = t.toLowerCase().split(' '); const s = new Set(); for (let i = 0; i + 5 <= w.length; i++) s.add(w.slice(i, i + 5).join(' ')); return s; };
    const A = sh(a), B = sh(b);
    let i = 0;
    for (const x of A) if (B.has(x)) i++;
    return i / Math.min(A.size, B.size);
}

test('15.0: każda strona serwera renderuje się kompletnie i bez adresu biura', () => {
    const files = seo.allFiles();
    assert.ok(files.length >= 300, 'stron: ' + files.length);
    for (const f of files) {
        const html = seo.render('/' + f, {});
        assert.ok(html, f);
        assert.ok(!/%%[A-Z]+%%|undefined|NaN|\[object /.test(html), 'pusty element w ' + f);
        assert.ok(html.includes(`<link rel="canonical" href="https://www.revserwis.pl/${f}">`), 'canonical ' + f);
        assert.equal((main(html).match(/<h1[\s>]/g) || []).length, 1, 'jeden H1 ' + f);
        assert.ok(!/Zwycięstwa|76-200/.test(html), 'bez adresu ' + f);
        const title = html.match(/<title>([^<]*)<\/title>/)[1];
        assert.ok(title.length > 20 && title.length < 120, 'tytuł ' + f);
    }
    assert.equal(seo.resolve('/nie-ma-takiej-strony.html'), null);
});

test('15.0: strony rzeczy, wersje miejskie tylko dla wybranych miast, gminy', () => {
    for (const t of things.things) {
        assert.ok(seo.resolve(`/${t.slug}.html`), t.slug);
        for (const k of cities.order) {
            const want = t.cities && things.cityPages.includes(k);
            assert.equal(Boolean(seo.resolve(`/${t.slug}-${k}.html`)), want, `${t.slug}-${k}`);
        }
    }
    for (const p of places) {
        const html = seo.render(`/uslugi-${p.slug}.html`, {});
        for (const v of p.villages) assert.ok(html.includes(v), `${p.slug}: wieś ${v}`);
    }
    const lod = seo.render('/wywoz-lodowki-ustka.html', {});
    assert.match(lod, /<h1 class="h1">Wywóz starej lodówki Ustka<\/h1>/);
    assert.match(lod, /Wystawka gminy czy odbiór z domu\?/);
    assert.ok(seo.keywordRows().length > 1000, 'fraz: ' + seo.keywordRows().length);
});

test('15.0: strony się nie powtarzają (średnie pokrycie tekstu < 50%)', () => {
    const groups = {
        gminy: places.map(p => `uslugi-${p.slug}.html`),
        rzeczyWMiescie: things.things.filter(t => t.cities).flatMap(t => things.cityPages.map(k => `${t.slug}-${k}.html`)).slice(0, 40),
        uslugiLokalne: ['odbior-odpadow', 'przeprowadzki', 'oproznianie-i-wywoz'].flatMap(s => ['slupsk', 'ustka', 'lebork', 'bytow', 'miastko', 'darlowo'].map(k => `${s}-${k}.html`))
    };
    for (const [name, files] of Object.entries(groups)) {
        const T = files.map(f => text(seo.render('/' + f, {})));
        let sum = 0, n = 0;
        for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { sum += overlap(T[i], T[j]); n++; }
        assert.ok(sum / n < 0.5, `${name}: średnio ${(sum / n).toFixed(2)}`);
    }
});

test('15.0: ceny „od” z RevMi, realizacje i opinie z miejscowości', () => {
    const prices = [{ name: 'Odbiór gabarytu', price: 120, unit: 'zł/szt.' }, { name: 'Opróżnianie mieszkania', price: 1500, unit: 'zł' }];
    assert.equal(seo.priceFor('gabaryt', prices), 'od 120 zł/szt.');
    assert.equal(seo.priceFor('opróżni', prices), 'od 1 500 zł');
    assert.equal(seo.priceFor('pianin', prices), '');
    assert.match(seo.render('/wywoz-gabarytow-lebork.html', { prices }), /od 120 zł\/szt\./);
    assert.ok(!seo.render('/wywoz-gabarytow-lebork.html', {}).includes('cena orientacyjna'), 'bez cen, gdy cennik wyłączony');

    const real = { id: 'a'.repeat(24), title: 'Opróżnienie piwnicy', service: 'Opróżnianie', city: 'Ustka', when: 'grudzień 2026', summary: 'Piwnica w bloku.', before: ['b'.repeat(24)], after: ['c'.repeat(24)] };
    const html = seo.render('/oproznianie-i-wywoz-ustka.html', { realizations: [real] });
    assert.ok(html.includes(`/api/realizacje/${real.id}/zdjecie/${real.before[0]}`), 'zdjęcie przed');
    assert.ok(html.includes('Opróżnienie piwnicy'), 'tytuł realizacji');
    assert.ok(!seo.render('/oproznianie-i-wywoz-ustka.html', {}).includes('id="realizacje"'), 'bez pustej sekcji realizacji');

    const r = seo.pickReviews({ places: ['Ustka'], limit: 2, key: 'x' });
    assert.ok(r.every(x => x.city === 'Ustka'), 'najpierw opinie z Ustki');
});

test('15.0: sitemap — strony statyczne i serwera, bez stron prywatnych', () => {
    const xml = seo.sitemapXml(fs.readdirSync(pub), '2026-12-11');
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
    assert.equal(new Set(locs).size, locs.length, 'bez duplikatów');
    assert.ok(locs.includes('https://www.revserwis.pl/'));
    for (const f of ['przeprowadzki.html', 'wycena.html', 'wywoz-lodowki.html', 'uslugi-kobylnica.html', 'odbior-pralki-lebork.html', 'przeprowadzki-gdansk.html']) assert.ok(locs.includes('https://www.revserwis.pl/' + f), f);
    for (const f of ['404.html', 'konto.html', 'konto-firma.html', 'googleb6fa384292467a1b.html']) assert.ok(!locs.includes('https://www.revserwis.pl/' + f), 'bez ' + f);
});

test('15.0: dane firmy bez adresu, LocalBusiness z obszarem działania', () => {
    for (const f of ['index.html', 'kontakt.html', 'realizacje.html', 'przeprowadzki.html', '404.html']) {
        const html = fs.readFileSync(path.join(pub, f), 'utf8');
        assert.ok(!/Zwycięstwa|76-200/.test(html), 'bez adresu: ' + f);
    }
    const index = fs.readFileSync(path.join(pub, 'index.html'), 'utf8');
    const org = JSON.parse(index.match(/<script type="application\/ld\+json">(\{[^<]*"@id":"https:\/\/www\.revserwis\.pl\/#organization"[^<]*\})<\/script>/)[1]);
    assert.equal(org.address, undefined);
    assert.ok(org.areaServed.some(a => a.name === 'Kobylnica'), 'gminy w areaServed');
    assert.ok(org.hasOfferCatalog.itemListElement.length === 6);
    const shell = fs.readFileSync(path.join(__dirname, '..', 'lib', 'seo', 'shell.html'), 'utf8');
    for (const k of ['%%TITLE%%', '%%DESC%%', '%%CANONICAL%%', '%%HEAD%%', '%%BODY%%']) assert.ok(shell.includes(k), k);
});

test('15.0: trasy serwera — strona, przekierowanie bez .html, 404, sitemap', async () => {
    let request, session, mongoose;
    try {
        request = require('supertest');
        session = require('express-session');
        mongoose = require('mongoose');
    } catch {
        return; // bez node_modules (np. sama walidacja danych) — pomijamy test tras
    }
    mongoose.set('bufferCommands', false);
    const { createApp } = require('../src/app');
    const app = createApp({ sessionStore: new session.MemoryStore() });

    const a = await request(app).get('/wywoz-lodowki-ustka.html');
    assert.equal(a.status, 200);
    assert.match(a.headers['content-type'], /html/);
    assert.match(a.text, /Wywóz starej lodówki Ustka/);

    const b = await request(app).get('/przeprowadzki-slupsk?x=1');
    assert.equal(b.status, 301);
    assert.equal(b.headers.location, '/przeprowadzki-slupsk.html?x=1');

    assert.equal((await request(app).get('/przeprowadzki-slupsk.html')).status, 200);
    assert.equal((await request(app).get('/uslugi-kepice.html')).status, 200);
    assert.equal((await request(app).get('/wywoz-lodowki-gdansk.html')).status, 404);
    assert.equal((await request(app).get('/przeprowadzki.html')).status, 200, 'strony statyczne działają dalej');

    const s = await request(app).get('/sitemap.xml');
    assert.equal(s.status, 200);
    assert.match(s.text, /uslugi-kobylnica\.html/);

    const old = await request(app).get('/odsniezanie-ustka.html');
    assert.equal(old.status, 301);
    assert.equal(old.headers.location, '/uslugi-ustka.html');
});
