'use strict';

/**
 * RevSerwis — strony lokalnego SEO generowane przez serwer (bez plików w repozytorium).
 *
 *  - usługa × miasto        przeprowadzki-ustka.html, odbior-odpadow-lebork.html … (te same adresy co dawne pliki)
 *  - hub miasta             uslugi-ustka.html
 *  - gmina / miejscowość    uslugi-kobylnica.html (wsie gminy w treści)
 *  - rzecz / praca          wywoz-lodowki.html, oproznianie-piwnicy.html …
 *  - rzecz × miasto         wywoz-lodowki-ustka.html (tylko things.cityPages i rzeczy z "cities": true)
 *  - sitemap.xml            strony statyczne z Public/ + wszystkie powyższe
 *
 * Dane: scripts/site-v13/{services,cities,things,places,reviews}.json.
 * Nagłówek i stopka: lib/seo/shell.html (tworzy go `npm run site`, ten sam wygląd co strony statyczne).
 * Czysta logika bez bazy — realizacje i cennik z RevMi przekazuje warstwa trasy (src/routes/seo-pages.js).
 */

const fs = require('fs');
const path = require('path');
const { loadB2b, b2bRoutes, createB2bRenderer, b2bKeywords } = require('./b2b');

const DATA_DIR = path.join(__dirname, '..', '..', 'scripts', 'site-v13');
const SHELL_FILE = path.join(__dirname, 'shell.html');

const BASE = 'https://www.revserwis.pl';
const TEL = '735 396 534';
const TELH = '+48735396534';
const WA = 'https://wa.me/48735396534?text=' + 'Dzie%C5%84%20dobry%2C%20chc%C4%99%20zapyta%C4%87%20o%20wycen%C4%99.';
const LOCAL_TIERS = new Set(['baza', 'blisko']);
const MONTH = { '01': 'styczeń', '02': 'luty', '03': 'marzec', '04': 'kwiecień', '05': 'maj', '06': 'czerwiec', '07': 'lipiec', '08': 'sierpień', '09': 'wrzesień', '10': 'październik', '11': 'listopad', '12': 'grudzień' };

/* ------------------------------------------------------------------ */
/* Narzędzia                                                            */
/* ------------------------------------------------------------------ */

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const urlenc = s => encodeURIComponent(String(s ?? ''));
const jsonld = d => `<script type="application/ld+json">${JSON.stringify(d).replace(/<\//g, '<\\/')}</script>`;
const lcFirst = s => s ? s.charAt(0).toLowerCase() + s.slice(1) : s;
const chip = (href, text, icon) => `<a class="chip" href="${href}">${icon ? `<i class="fa-solid ${icon}" style="color:var(--mint)"></i>` : ''}${esc(text)}</a>`;
const list = arr => arr.filter(Boolean).join(', ');

/** Stały wybór wariantu zdania dla danej strony — różne strony dostają różne sformułowania, ta sama strona zawsze to samo. */
function pick(key, variants) {
    let h = 0;
    for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return variants[h % variants.length];
}

function fmtTime(min) {
    if (min < 60) return `${min} min`;
    return `${Math.floor(min / 60)} h${min % 60 ? ' ' + (min % 60) + ' min' : ''}`;
}
const fmtDist = c => c.km ? `ok. ${c.km} km · ok. ${fmtTime(c.min)} dojazdu` : 'tu jest nasza baza';
const homeRegion = c => c.region === 'pomorskie' || c.region === 'zachodniopomorskie';

function fmtPrice(item) {
    const n = Number(item.price) || 0;
    const s = (Number.isInteger(n) ? String(n) : n.toFixed(2).replace('.', ',')).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    const unit = item.unit && item.unit !== 'zł' ? item.unit : 'zł';
    return `od ${s} ${unit}`;
}

/* ------------------------------------------------------------------ */
/* Dane                                                                 */
/* ------------------------------------------------------------------ */

let DB = null;

function readJson(name) {
    return JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), 'utf8'));
}

function load() {
    const cd = readJson('cities.json');
    const services = readJson('services.json').services;
    const th = readJson('things.json');
    const places = readJson('places.json').places;
    const reviews = readJson('reviews.json');
    const shell = fs.readFileSync(SHELL_FILE, 'utf8');

    const C = cd.cities;
    const order = cd.order;
    const svcByKey = Object.fromEntries(services.map(s => [s.key, s]));
    const thingBySlug = Object.fromEntries(th.things.map(t => [t.slug, t]));
    const placeBySlug = Object.fromEntries(places.map(p => [p.slug, p]));
    const cityPages = th.cityPages.filter(k => C[k]);

    // Mapa adresów → opis strony.
    const routes = new Map();
    const add = (file, desc) => {
        if (routes.has(file)) throw new Error(`lib/seo: adres ${file} występuje dwa razy`);
        routes.set(file, desc);
    };
    for (const key of order) {
        for (const s of services) add(`${s.city}-${key}.html`, { type: 'svcCity', s, key });
        add(`uslugi-${key}.html`, { type: 'cityHub', key });
    }
    for (const p of places) {
        if (C[p.slug]) throw new Error(`lib/seo: miejscowość ${p.slug} jest już w cities.json`);
        add(`uslugi-${p.slug}.html`, { type: 'place', p });
    }
    for (const t of th.things) {
        if (!svcByKey[t.service]) throw new Error(`lib/seo: rzecz ${t.slug} ma nieznaną usługę ${t.service}`);
        add(`${t.slug}.html`, { type: 'thing', t });
        if (t.cities) for (const key of cityPages) add(`${t.slug}-${key}.html`, { type: 'thingCity', t, key });
    }

    const b2b = loadB2b();
    for (const [file, desc] of b2bRoutes(b2b)) {
        if (desc.key && !C[desc.key]) throw new Error(`lib/seo/b2b: nieznane miasto ${desc.key}`);
        add(file, desc);
    }

    DB = { b2b, C, order, services, svcByKey, things: th.things, thingBySlug, places, placeBySlug, cityPages, reviews, shell, routes };
    return DB;
}

const db = () => DB || load();
let B2B_VIEWS = null;
const b2bViews = () => B2B_VIEWS || (B2B_VIEWS = createB2bRenderer({ esc, chip, crumbs, faqBlock, lcFirst, list, pick, fmtDist, page, zoneAside, reviewCards, pickReviews, realizationsSection, BASE, TEL, TELH, WA }));

/* ------------------------------------------------------------------ */
/* Wspólne elementy (ten sam HTML co w scripts/site-v13/build.pl)       */
/* ------------------------------------------------------------------ */

function crumbs(items) {
    const all = [['RevSerwis', '/'], ...items];
    const html = all.map(([name, href]) => href ? `<a href="${href}">${esc(name)}</a>` : `<span>${esc(name)}</span>`).join(' <span aria-hidden="true">›</span> ');
    const ld = {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList',
        itemListElement: all.map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, ...(href ? { item: BASE + href } : {}) }))
    };
    return [`<nav class="crumbs wrap" aria-label="Okruszki">${html}</nav>`, ld];
}

function faqBlock(items) {
    const html = items.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('');
    const ld = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };
    return [`<div class="faq">${html}</div>`, ld];
}

function finalCta(title, link) {
    return `<section class="final"><div class="wrap"><div class="box"><div><h2>${esc(title)}</h2><p>Bezpłatnie i bez zobowiązań. W pilnych sprawach zadzwoń: ${TEL}.</p></div><a class="btn btn-dark" href="${link}">Wyceń zlecenie</a></div></div></section>`;
}

const totalReviews = () => db().reviews.google.count + db().reviews.fixly.count;

function zoneAside(c, title) {
    const home = homeRegion(c);
    return `<aside><div class="zone"><h2 class="h3" style="display:flex;gap:10px;align-items:center"><span class="sw ${home ? 'home' : 'partner'}" style="margin:0"></span>${esc(title || (home ? 'Z bazy w Słupsku' : 'Z partnerami RevSerwis'))}</h2><p style="margin-top:8px">${esc(c.route)}</p><ul><li><i class="fa-solid fa-route"></i>${fmtDist(c)}</li><li><i class="fa-solid fa-location-dot"></i>${esc(c.county)}, woj. ${esc(c.region)}</li></ul></div></aside>`;
}

function facts(c, price) {
    const dist = c.km ? `<div><b>${c.km} km</b><span>od bazy w Słupsku</span></div>` : '<div><b>Baza</b><span>nasze busy są tutaj</span></div>';
    const third = price ? `<div><b>${esc(price)}</b><span>cena orientacyjna</span></div>` : `<div><b>5,0 ★</b><span>${totalReviews()} opinii</span></div>`;
    return `<div class="facts">${dist}<div><b>do 24 h</b><span>czas na wycenę</span></div>${third}</div>`;
}

/** Opinie: najpierw z tej miejscowości i usługi, potem z miejscowości, potem z usługi, na końcu dowolne. */
function pickReviews({ places = [], service = '', limit = 2, key = '' }) {
    const base = db().reviews.reviews.filter(r => r.text);
    // Każda strona zaczyna od innej opinii — strony bez lokalnych opinii nie powtarzają tych samych tekstów.
    const off = key ? pick(key, base.map((_, i) => i)) : 0;
    const all = base.slice(off).concat(base.slice(0, off));
    const inPlace = r => places.length && r.city && places.includes(r.city);
    const sameSvc = r => service && r.service === service;
    const tiers = [r => inPlace(r) && sameSvc(r), inPlace, sameSvc, () => true];
    const out = [];
    for (const test of tiers) {
        for (const r of all) if (out.length < limit && !out.includes(r) && test(r)) out.push(r);
    }
    return out;
}

function reviewCards(reviews) {
    return reviews.map(r => {
        const [y, m] = String(r.date || '').split('-');
        const when = `${MONTH[m] || ''} ${y || ''}`.trim() + (r.city ? ` · ${esc(r.city)}` : '');
        const src = r.src === 'google' ? '<i class="fa-brands fa-google"></i>Google' : '<span class="fixly">F</span>Fixly';
        const tag = r.service ? `<div class="tag"><span class="chip">${esc(r.service)}</span></div>` : '';
        return `<article class="rev" data-src="${esc(r.src)}"><header><span class="av" aria-hidden="true">${esc(String(r.author || '?').charAt(0).toUpperCase())}</span><div><b>${esc(r.author)}</b><small>${when}</small></div><span class="s">${src}</span></header><div class="stars" aria-label="Ocena 5 na 5">★★★★★</div><p>${esc(r.text)}</p>${tag}</article>`;
    }).join('');
}

/** Realizacje z RevMi wyrenderowane w HTML (Google widzi je od razu, bez skryptu). */
function realizationsSection(items, title) {
    if (!items || !items.length) return '';
    const img = (r, id, label) => `<figure><img loading="lazy" src="/api/realizacje/${esc(r.id)}/zdjecie/${esc(id)}" alt="${esc(label + ': ' + r.title)}"><figcaption>${label}</figcaption></figure>`;
    const cards = items.map(r => {
        const b = (r.before || [])[0], a = (r.after || [])[0];
        const pics = b && a ? img(r, b, 'Przed') + img(r, a, 'Po') : b ? img(r, b, 'Przed') : a ? img(r, a, 'Po') : '';
        const meta = [r.city, r.service, r.when].filter(Boolean).join(' · ');
        return `<article class="case">${pics ? `<div class="ba${b && a ? '' : ' single'}">${pics}</div>` : ''}<div class="c"><b>${esc(r.title)}</b>${meta ? `<small>${esc(meta)}</small>` : ''}${r.summary ? `<p>${esc(r.summary)}</p>` : ''}</div></article>`;
    }).join('');
    return `<section class="sec tight" id="realizacje"><div class="wrap"><div class="sec-head"><div><h2 class="h2">${esc(title)}</h2><p class="lead">Zdjęcia przed i po z naszych zleceń.</p></div><a class="btn btn-ghost" href="/realizacje.html#realizacje">Wszystkie realizacje</a></div><div class="real">${cards}</div></div></section>`;
}

function priceFor(re, prices) {
    if (!re || !prices || !prices.length) return '';
    let rx;
    try { rx = new RegExp(re, 'i'); } catch { return ''; }
    const item = prices.find(p => Number(p.price) > 0 && rx.test(p.name || ''));
    return item ? fmtPrice(item) : '';
}

/** „Dlaczego nie czekać na wystawkę gminy” — dla wywozu gabarytów, AGD i opróżniania. */
function wystawkaBlock(place, opts = {}) {
    if (!opts.full) {
        // Krótka wersja (strony rzeczy i gmin) — kilka sformułowań, żeby strony się nie powtarzały.
        const key = opts.key || (place && place.name) || '';
        const intro = pick(key, [
            'Gminna wystawka jest tańsza, ale odbywa się rzadko, a rzeczy trzeba samemu znieść pod budynek. My przyjeżdżamy w Twoim terminie i wynosimy wszystko z mieszkania, domu czy posesji.',
            'Nie chcesz czekać na termin wystawki i znosić wszystkiego samemu? Przyjedziemy zwykle w ciągu 1–3 dni i wyniesiemy rzeczy z każdego piętra.',
            'Wystawka gminna to dobre rozwiązanie, jeśli możesz poczekać i sam zniesiesz rzeczy pod dom. Jeśli nie, wystarczy jeden telefon albo formularz, a resztą zajmiemy się my.'
        ]);
        const agd = opts.agd ? ' Zużyty sprzęt AGD i RTV często nie jest zabierany z wystawki i trzeba go osobno zawieźć do PSZOK. My oddajemy go do recyklingu za Ciebie.' : '';
        return `<h3>Wystawka gminy czy odbiór z domu?</h3><p>${esc(intro + agd)}</p>`;
    }
    return `<div class="card" style="margin:28px 0"><h2 class="h3" style="margin-bottom:10px">Dlaczego nie czekać na wystawkę gminy?</h2>`
        + `<p>W wielu gminach${place ? `, także ${place.in},` : ''} odpady wielkogabarytowe odbierane są w ramach opłaty śmieciowej, ale tylko w wyznaczonych terminach i sprzed posesji. Rzeczy trzeba samemu znieść pod budynek, a lodówki, pralki czy telewizory często trzeba osobno zawieźć do PSZOK. Jeśli termin Ci pasuje i masz kogo poprosić o pomoc, wystawka jest najtańsza. Jeśli nie, przyjedziemy my.</p>`
        + '<ul><li><b>Twój termin</b>, zwykle w ciągu 1–3 dni, a nie raz na kilka miesięcy</li><li><b>Wynosimy sami</b> z mieszkania, piwnicy, strychu i garażu, z każdego piętra</li><li><b>Wszystko naraz</b>: meble, AGD, RTV, materace i gruz w workach</li><li><b>Nic nie stoi pod blokiem</b> tygodniami i nie znika w nocy na złom</li></ul></div>';
}

function page({ file, title, desc, ld = [], body, noindex = false, active = '' }) {
    const head = (noindex ? '<meta name="robots" content="noindex, follow">\n' : '') + ld.map(jsonld).join('\n');
    const fill = { '%%TITLE%%': esc(title), '%%DESC%%': esc(desc), '%%CANONICAL%%': `${BASE}/${file}`, '%%HEAD%%': head, '%%BODY%%': body };
    let html = db().shell;
    // Szablon zaznacza w menu „Usługi”; strony B2B zaznaczają „Dla firm”.
    if (active === 'firmy') html = html.replace(' aria-current="page"', '').replace('<a href="/dla-firm.html">Dla firm</a>', '<a href="/dla-firm.html" aria-current="page">Dla firm</a>')
        .replace('<a class="q" href="/wycena.html">', `<a class="q" href="${body.includes('id="zapytanie"') ? '' : '/dla-firm.html'}#zapytanie">`);
    for (const [k, v] of Object.entries(fill)) html = html.split(k).join(v);
    return html;
}

const serviceLd = (name, s, areaServed, file) => ({ '@context': 'https://schema.org', '@type': 'Service', name, serviceType: s.name, provider: { '@id': `${BASE}/#organization` }, areaServed, url: `${BASE}/${file}` });

/** Najbliższe miasta z listy (po odległości od Słupska, jak w generatorze). */
function cityNear(key, n) {
    const { C, order } = db();
    const me = C[key];
    return order.filter(k => k !== key).sort((a, b) => Math.abs(C[a].km - me.km) - Math.abs(C[b].km - me.km) || a.localeCompare(b)).slice(0, n);
}

/** Link do strony rzeczy: wersja miejska, jeśli istnieje, inaczej ogólna. */
function thingHref(t, key) {
    const file = key && t.cities && db().cityPages.includes(key) ? `${t.slug}-${key}.html` : `${t.slug}.html`;
    return '/' + file;
}

function thingChips(things, key) {
    return things.map(t => chip(thingHref(t, key), key && t.cities && db().cityPages.includes(key) ? `${t.name} ${db().C[key].name}` : t.name, t.icon)).join('');
}

const placesNearCity = key => db().places.filter(p => p.nearCity === key);

/* ------------------------------------------------------------------ */
/* Usługa × miasto                                                      */
/* ------------------------------------------------------------------ */

function cityAccess(c) {
    if (c.tier === 'baza') return `W ${c.loc} jesteśmy na miejscu, więc w pilnych sprawach przyjeżdżamy często tego samego dnia.`;
    if (c.tier === 'blisko') return `${c.name} leży blisko naszej bazy (${c.km} km), dlatego terminy są krótkie, a koszt dojazdu niewielki.`;
    if (homeRegion(c)) return `Do ${c.gen} jedziemy z bazy w Słupsku (${c.km} km). Większe zlecenia planujemy na pełny dzień, żeby nie doliczać dodatkowych dojazdów.`;
    return `${c.name} obsługujemy razem z zaufanymi partnerami, a Ty masz jeden kontakt i jedną fakturę od RevSerwis.`;
}

function cityServiceText(s, c) {
    const t = {
        przeprowadzki: `Zabudowa ${c.in} to ${c.housing}. Dlatego w formularzu pytamy o piętro, windę i odległość od parkingu: od tego zależy, ile osób wyślemy i ile potrwa noszenie. Przeprowadzamy mieszkania, domy i biura, ${c.in} i z ${c.gen} w każdą stronę Polski.`,
        'oproznianie-i-wywoz': `Opróżniamy mieszkania, domy, garaże, piwnice i strychy ${c.in}. Typowe zlecenia to mieszkania pod sprzedaż lub wynajem, lokale po najemcach i mieszkania po zmarłych. Zabudowa ${c.in} to ${c.housing}, więc ekipę dobieramy do pięter i dojścia.`,
        'transport-rzeczy': `Przywozimy meble, AGD i ładunki ${c.in}: ze sklepów, z OLX, od osób prywatnych i z magazynów. Wnosimy na piętro, a przy okazji możemy zabrać stary mebel do utylizacji.`,
        'odbior-odpadow': `Odbieramy gabaryty, AGD, RTV, odpady zielone i gruz w workach ${c.in}. Sami wynosimy z mieszkania, piwnicy czy posesji i oddajemy wszystko do legalnej utylizacji.`,
        rozbiorki: `Przygotowujemy mieszkania ${c.in} do remontu: kucie płytek, rozbiórki pieców, zrywanie tapet, kasetonów, boazerii, podłóg i sufitów, skuwanie tynków, demontaż sanitariatów i wywóz gruzu. W budynkach takich jak ${c.in} (${c.housing}) dbamy o zabezpieczenie klatki i sąsiadów.`,
        'przewozy-osob': `Wozimy osoby z ${c.gen} i okolic na lotniska, wesela, imprezy i wyjazdy firmowe. Busy mieszczą do 8 osób z bagażem.`
    };
    return t[s.city];
}

function renderSvcCity({ s, key }, ctx, file) {
    const { C, services, things } = db();
    const c = C[key];
    const local = LOCAL_TIERS.has(c.tier);
    const home = homeRegion(c);
    const h1 = `${s.h1city} ${c.name}`;
    const [cr, crld] = crumbs([[s.name, '/' + s.page], [c.name, '']]);
    const access = cityAccess(c);
    const nearv = list(c.near || []);
    const sThings = things.filter(t => t.service === s.key);
    const price = local ? (sThings.map(t => priceFor(t.price, ctx.prices)).find(Boolean) || '') : '';
    const faq = [
        [`Ile kosztuje ${lcFirst(s.name)} ${c.in}?`, `Cena zależy od zakresu, pięter, windy i dojazdu. Wypełnij formularz, a dokładną wycenę dostaniesz do 24 godzin.${price ? ` Orientacyjnie: ${price}.` : ''} Dojazd do ${c.gen}: ${fmtDist(c)}.`],
        [`Jak szybko możecie przyjechać do ${c.gen}?`, access],
        [`Czy obsługujecie okolice ${c.gen}?`, `Tak, także miejscowości takie jak ${nearv}.`]
    ];
    if (local) {
        const sf = s.faq[(key.length + s.key.length) % s.faq.length];
        faq.push(sf);
        if (sThings.length) faq.push([`Co najczęściej zamawiacie ${c.in}?`, `Najczęściej: ${sThings.slice(0, 5).map(t => lcFirst(t.name)).join(', ')}. Każde z tych zleceń wycenimy osobno albo razem, jeśli robimy je za jednym przyjazdem.`]);
    }
    const [faqh, faqld] = faqBlock(faq);
    const inc = s.includes.map(x => `<li>${esc(x)}</li>`).join('');
    const otherSvc = services.filter(x => x !== s).map(x => chip(`/${x.city}-${key}.html`, `${x.h1city} ${c.name}`)).join('') + chip(`/uslugi-${key}.html`, `Wszystkie usługi: ${c.name}`);
    const nearLinks = cityNear(key, 6).map(k => chip(`/${s.city}-${k}.html`, `${s.h1city} ${C[k].name}`)).join('');
    const q = `/wycena.html?usluga=${s.form}&amp;miasto=${urlenc(c.name)}`;
    const reviews = pickReviews({ places: [c.name], service: s.review, limit: 2, key: file });

    let extra = '';
    if (local) {
        if (sThings.length) extra += `<h3>Najczęściej zamawiane ${esc(c.in)}</h3><div class="linkgrid" style="margin-bottom:8px">${thingChips(sThings, key)}</div>`;
        if (s.key === 'odpady' || s.key === 'oproznianie') extra += wystawkaBlock(c, { full: s.key === 'odpady' && c.tier === 'baza', key: file, agd: s.key === 'odpady' });
    }
    const placeLinks = local ? placesNearCity(key).map(p => chip(`/uslugi-${p.slug}.html`, p.name)).join('') : '';
    const intro = local ? pick(file, [
        `${s.name} ${c.in} robimy z bazy w Słupsku, z własną ekipą i busem.`,
        `${c.name} to dla nas lokalna trasa — ${s.name.toLowerCase()} ${c.in} realizujemy własną ekipą.`,
        `Własna ekipa, własny bus i stała cena z wyceny: tak wygląda ${s.name.toLowerCase()} ${c.in}.`
    ]) : '';

    const body = `
${cr}
<section class="page-hero"><div class="wrap twocol">
  <div><h1 class="h1">${esc(h1)}</h1><p class="lead">${esc(s.lead)}</p>
    <div class="ctas"><a class="btn btn-mint" href="${q}">Wyceń w ${esc(c.loc)}</a><a class="btn btn-ghost" href="tel:${TELH}"><i class="fa-solid fa-phone"></i>${TEL}</a></div>
    ${facts(c, price)}</div>
  ${zoneAside(c)}
</div></section>
<section class="sec tight" style="padding-top:56px"><div class="wrap twocol">
  <div class="prose">
    <h2 style="margin-top:0">${esc(s.name)} ${esc(c.in)}</h2>${intro ? `<p>${esc(intro)}</p>` : ''}<p>${esc(c.about)}</p><p>${esc(cityServiceText(s, c))}</p><p>${esc(access)}</p>
    ${c.areas && c.areas.length ? `<h3>Dzielnice i osiedla</h3><p>Pracujemy w całym mieście, m.in.: ${esc(list(c.areas))}.</p>` : ''}
    ${nearv ? `<h3>Okolice</h3><p>Dojeżdżamy też do: ${esc(nearv)}.</p>` : ''}
    ${extra}
    <h2>Co obejmuje usługa</h2><ul>${inc}</ul>
    <h2>Pytania</h2>${faqh}
  </div>
  <aside><div class="card"><h2 class="h3" style="margin-bottom:10px">Wycena do 24 h</h2><p class="muted small" style="margin-bottom:16px">Opisz zlecenie w formularzu. Dokładną cenę wyślemy SMS-em i do panelu klienta.</p><a class="btn btn-mint" style="width:100%" href="${q}">Wyceń zlecenie</a><a class="btn btn-ghost" style="width:100%;margin-top:10px" href="${WA}" rel="noopener" target="_blank"><i class="fa-brands fa-whatsapp"></i>Napisz na WhatsApp</a></div>
    <div>${reviewCards(reviews)}</div></aside>
</div></section>
${realizationsSection(ctx.realizations, `Realizacje: ${s.name.toLowerCase()} ${c.in}`)}
<section class="sec tight"><div class="wrap"><h2 class="h3" style="margin-bottom:14px">Inne usługi: ${esc(c.name)}</h2><div class="linkgrid">${otherSvc}</div>
  <h2 class="h3" style="margin:34px 0 14px">${esc(s.h1city)} w okolicy</h2><div class="linkgrid">${nearLinks}</div>
  ${placeLinks ? `<h2 class="h3" style="margin:34px 0 14px">Gminy i wsie w okolicy ${esc(c.gen)}</h2><div class="linkgrid">${placeLinks}</div>` : ''}</div></section>
${finalCta(`${h1}: wycena do 24 h`, q)}
`;
    const title = local ? `${s.cityTitle.replace('{city}', c.name)} | RevSerwis` : `${h1} — wycena do 24 h | RevSerwis`;
    const desc = `${h1}: ${s.short} ${home ? 'Ekipa z bazy w Słupsku' : 'Realizacja z partnerami RevSerwis'}, ${fmtDist(c)}.${price ? ` Cena ${price}.` : ''} Wycena do 24 h, faktura VAT.`;
    return page({ file, title, desc, ld: [serviceLd(h1, s, { '@type': 'City', name: c.name }, file), crld, faqld], body });
}

/* ------------------------------------------------------------------ */
/* Hub miasta                                                           */
/* ------------------------------------------------------------------ */

function svcRows(rows) {
    return `<div class="svc">${rows.map(r => `<div class="svc-row"><div class="svc-ic"><i class="fa-solid ${r.s.icon}" aria-hidden="true"></i></div><div><h3>${r.href ? `<a href="${r.href}">${esc(r.name)}</a>` : esc(r.name)}</h3><p>${esc(r.s.short)}</p></div><div class="scope">${r.s.scope.map(x => `<span class="chip">${esc(x)}</span>`).join('')}</div><a class="btn btn-ghost btn-sm go" href="${r.q}">Wyceń</a></div>`).join('')}</div>`;
}

function renderCityHub({ key }, ctx, file) {
    const { C, services, things, b2b } = db();
    const c = C[key];
    const local = LOCAL_TIERS.has(c.tier);
    const firmLinks = b2bViews().cityLinks(b2b, key, C);
    const [cr, crld] = crumbs([['Obszar działania', '/obszar-dzialania.html'], [c.name, '']]);
    const nearLinks = cityNear(key, 6).map(k => chip(`/uslugi-${k}.html`, C[k].name)).join('') + chip('/obszar-dzialania.html', 'Cała mapa');
    const rows = services.map(s => ({ s, name: `${s.h1city} ${c.name}`, href: `/${s.city}-${key}.html`, q: `/wycena.html?usluga=${s.form}&amp;miasto=${urlenc(c.name)}` }));
    const placeLinks = local ? placesNearCity(key).map(p => chip(`/uslugi-${p.slug}.html`, p.name)).join('') : '';
    const popular = local ? things.filter(t => t.cities).concat(things.filter(t => !t.cities).slice(0, 6)) : [];
    const reviews = local ? pickReviews({ places: [c.name], limit: 3, key: file }) : [];
    const body = `
${cr}
<section class="page-hero"><div class="wrap twocol">
  <div><h1 class="h1">RevSerwis ${esc(c.name)}</h1><p class="lead">Przeprowadzki, opróżnianie, transport z wniesieniem, odbiór odpadów, rozbiórki i przewóz osób ${esc(c.in)}. ${esc(c.about)}</p>
    <div class="ctas"><a class="btn btn-mint" href="/wycena.html?miasto=${urlenc(c.name)}">Wyceń zlecenie</a><a class="btn btn-ghost" href="tel:${TELH}"><i class="fa-solid fa-phone"></i>${TEL}</a></div></div>
  ${zoneAside(c)}
</div></section>
<section class="sec tight" style="padding-top:40px"><div class="wrap">${svcRows(rows)}</div></section>
${firmLinks ? `<section class="sec tight"><div class="wrap"><h2 class="h3" style="margin-bottom:14px">Dla firm ${esc(c.in)}</h2><div class="linkgrid">${firmLinks}${chip('/dla-firm.html', 'Cała oferta dla firm')}</div></div></section>` : ''}
${popular.length ? `<section class="sec tight"><div class="wrap"><h2 class="h3" style="margin-bottom:14px">Najczęściej zamawiane ${esc(c.in)}</h2><div class="linkgrid">${thingChips(popular, key)}</div></div></section>` : ''}
${reviews.length ? `<section class="sec tight"><div class="wrap"><h2 class="h3" style="margin-bottom:14px">Opinie klientów</h2><div class="revs">${reviewCards(reviews)}</div></div></section>` : ''}
${realizationsSection(ctx.realizations, `Realizacje ${c.in}`)}
<section class="sec tight"><div class="wrap"><h2 class="h3" style="margin-bottom:14px">Miasta w okolicy</h2><div class="linkgrid">${nearLinks}</div>
  ${placeLinks ? `<h2 class="h3" style="margin:34px 0 14px">Gminy i wsie w okolicy</h2><div class="linkgrid">${placeLinks}</div>` : ''}</div></section>
${finalCta('Opisz zlecenie, wycenę dostaniesz do 24 h.', '/wycena.html')}
`;
    return page({
        file, title: `RevSerwis ${c.name} — przeprowadzki, opróżnianie, transport, odpady, rozbiórki`,
        desc: `Usługi RevSerwis ${c.in}: przeprowadzki, opróżnianie, transport z wniesieniem, odbiór odpadów, rozbiórki i przewóz osób. ${fmtDist(c)}. Wycena do 24 h.`,
        ld: [crld], body
    });
}

/* ------------------------------------------------------------------ */
/* Gmina / mniejsza miejscowość                                         */
/* ------------------------------------------------------------------ */

function placeAsCity(p) {
    return { ...p, loc: p.in.replace(/^w /, ''), route: `Do ${p.gen} jedziemy z bazy w Słupsku ok. ${fmtTime(p.min)} (${p.km} km).`, tier: p.km <= 25 ? 'blisko' : 'pomorze' };
}

function renderPlace({ p }, ctx, file) {
    const { C, services, things, places } = db();
    const c = placeAsCity(p);
    const near = C[p.nearCity];
    const [cr, crld] = crumbs([['Obszar działania', '/obszar-dzialania.html'], [p.name, '']]);
    const villages = p.villages || [];
    const rows = services.map(s => ({ s, name: `${s.h1city} ${p.name}`, href: '', q: `/wycena.html?usluga=${s.form}&amp;miasto=${urlenc(p.name)}` }));
    const tour = (p.tags || []).includes('turystyka') || (p.tags || []).includes('morze');
    const speed = p.km <= 25 ? 'Do ' + p.gen + ' mamy blisko, więc terminy są krótkie: często w ciągu 1–2 dni.' : 'Zwykle przyjeżdżamy w ciągu 1–3 dni. Większe zlecenia planujemy na pełny dzień, żeby jeden dojazd obsłużył całe zlecenie.';
    const faq = [
        [`Ile kosztuje dojazd do ${p.gen}?`, `${p.name} leży ok. ${p.km} km od naszej bazy w Słupsku. Dojazd wliczamy w cenę z wyceny i nie doliczamy go na miejscu. Taniej wychodzi, gdy łączymy kilka rzeczy w jednym zleceniu.`],
        [`Jak szybko przyjedziecie do ${p.gen}?`, speed],
        villages.length ? [`Czy dojeżdżacie do wsi w gminie, np. ${villages.slice(0, 3).join(', ')}?`, `Tak, obsługujemy całą okolicę ${p.gen}, m.in. ${list(villages)}.`] : null,
        tour ? ['Czy wystawiacie fakturę dla kwater i pensjonatów?', `Tak, fakturę VAT, także zbiorczą za kilka zleceń w sezonie. Właścicielom obiektów ${p.in} możemy zaproponować stały cennik.`] : [`Co najczęściej robicie ${p.in}?`, `Najczęściej opróżniamy domy i budynki gospodarcze, wywozimy stare AGD i meble oraz pomagamy w przeprowadzkach z ${p.gen} i do ${p.gen}. Zabudowa to ${p.housing}.`]
    ].filter(Boolean);
    const [faqh, faqld] = faqBlock(faq);
    const popular = ['wywoz-gabarytow', 'wywoz-lodowki', 'odbior-pralki', 'wywoz-mebli', 'oproznianie-domu', 'oproznianie-mieszkania-po-zmarlym', 'oproznianie-garazu', 'transport-mebli', 'transport-z-olx', 'wywoz-gruzu']
        .map(s => db().thingBySlug[s]).filter(Boolean);
    if ((p.tags || []).includes('turystyka') || (p.tags || []).includes('morze')) popular.unshift(db().thingBySlug['wywoz-materaca']);
    { const off = pick(file, [0, 1, 2, 3, 4]); popular.splice(0, popular.length, ...popular.slice(off).concat(popular.slice(0, off)).slice(0, 5)); }
    const reviews = pickReviews({ places: [p.name, ...villages], limit: 1, key: file });
    const others = places.filter(x => x !== p && (x.nearCity === p.nearCity || Math.abs(x.km - p.km) <= 10)).slice(0, 8).map(x => chip(`/uslugi-${x.slug}.html`, x.name)).join('');
    const tourism = (p.tags || []).includes('turystyka') || (p.tags || []).includes('morze')
        ? `<h3>Dla kwater, pensjonatów i ośrodków</h3><p>Poza sezonem wymieniamy wyposażenie pokoi: wynosimy stare łóżka, materace i meble, wnosimy i rozstawiamy nowe, a stare oddajemy do utylizacji. Pracujemy też wieczorami i w weekendy. Zobacz <a href="/dla-firm.html">ofertę dla firm</a>.</p>` : '';
    const body = `
${cr}
<section class="page-hero"><div class="wrap twocol">
  <div><h1 class="h1">${esc(p.name)}: wywóz gabarytów, opróżnianie, przeprowadzki</h1><p class="lead">${esc(p.about)}</p>
    <div class="ctas"><a class="btn btn-mint" href="/wycena.html?miasto=${urlenc(p.name)}">Wyceń ${esc(p.in)}</a><a class="btn btn-ghost" href="tel:${TELH}"><i class="fa-solid fa-phone"></i>${TEL}</a></div>
    ${facts(c, '')}</div>
  ${zoneAside(c)}
</div></section>
<section class="sec tight" style="padding-top:40px"><div class="wrap"><h2 class="h3" style="margin-bottom:14px">Usługi ${esc(p.in)}</h2><div class="linkgrid">${services.map(s => chip(`/wycena.html?usluga=${s.form}&amp;miasto=${urlenc(p.name)}`, `${s.h1city} ${p.name}`, s.icon)).join('')}</div></div></section>
<section class="sec tight"><div class="wrap twocol">
  <div class="prose">
    <h2 style="margin-top:0">RevSerwis ${esc(p.in)} i okolicy</h2>
    <p>Zabudowa ${esc(p.in)} i w okolicy to ${esc(p.housing)}. Dlatego przy wycenie pytamy o dojazd do domu, piętra i to, czy bus podjedzie pod drzwi. Od tego zależy, ile osób wyślemy i ile potrwa praca.</p>
    ${villages.length ? `<h3>Miejscowości w okolicy</h3><p>Dojeżdżamy do ${esc(p.gen)} i okolicznych wsi, m.in.: ${esc(list(villages))}.</p>` : ''}
    ${tourism}
    <h3>Najczęściej zamawiane ${esc(p.in)}</h3><div class="linkgrid" style="margin-bottom:8px">${thingChips(popular, '')}</div>
    ${wystawkaBlock(p, { key: file, agd: true })}
    <h2>Pytania</h2>${faqh}
  </div>
  <aside><div class="card"><h2 class="h3" style="margin-bottom:10px">Wycena do 24 h</h2><p class="muted small" style="margin-bottom:16px">Opisz zlecenie w formularzu albo wyślij zdjęcia na WhatsApp. Dokładną cenę wyślemy SMS-em.</p><a class="btn btn-mint" style="width:100%" href="/wycena.html?miasto=${urlenc(p.name)}">Wyceń zlecenie</a><a class="btn btn-ghost" style="width:100%;margin-top:10px" href="${WA}" rel="noopener" target="_blank"><i class="fa-brands fa-whatsapp"></i>Napisz na WhatsApp</a></div>
    <div>${reviewCards(reviews)}</div></aside>
</div></section>
${realizationsSection(ctx.realizations, `Realizacje ${p.in} i okolicy`)}
<section class="sec tight"><div class="wrap">
  ${near ? `<h2 class="h3" style="margin-bottom:14px">Najbliższe miasto: ${esc(near.name)}</h2><div class="linkgrid">${services.slice(0, 4).map(s => chip(`/${s.city}-${p.nearCity}.html`, `${s.h1city} ${near.name}`)).join('')}${chip(`/uslugi-${p.nearCity}.html`, `Wszystkie usługi: ${near.name}`)}</div>` : ''}
  ${others ? `<h2 class="h3" style="margin:34px 0 14px">Inne gminy w okolicy</h2><div class="linkgrid">${others}${chip('/obszar-dzialania.html', 'Cały obszar działania')}</div>` : ''}
</div></section>
${finalCta(`${p.name}: wycena do 24 h`, `/wycena.html?miasto=${urlenc(p.name)}`)}
`;
    const ld = {
        '@context': 'https://schema.org', '@type': 'Service', name: `Usługi RevSerwis ${p.in}`, serviceType: services.map(s => s.name),
        provider: { '@id': `${BASE}/#organization` }, areaServed: [{ '@type': 'Place', name: p.name }, ...villages.map(v => ({ '@type': 'Place', name: v }))], url: `${BASE}/${file}`
    };
    return page({
        file, title: `${p.name} — wywóz gabarytów, opróżnianie, przeprowadzki, transport | RevSerwis`,
        desc: `RevSerwis ${p.in} i okolicy (${list(villages.slice(0, 4))}): wywóz gabarytów i AGD, opróżnianie domów, przeprowadzki, transport z wniesieniem. ${fmtDist(c)}. Wycena do 24 h.`,
        ld: [ld, crld, faqld], body
    });
}

/* ------------------------------------------------------------------ */
/* Rzecz / praca (ogólna i w mieście)                                   */
/* ------------------------------------------------------------------ */

function renderThing({ t, key }, ctx, file) {
    const { C, svcByKey, thingBySlug, cityPages } = db();
    const s = svcByKey[t.service];
    const c = key ? C[key] : null;
    const h1 = c ? `${t.h1} ${c.name}` : t.h1;
    const price = priceFor(t.price, ctx.prices);
    const q = `/wycena.html?usluga=${s.form}${c ? `&amp;miasto=${urlenc(c.name)}` : ''}`;
    const [cr, crld] = crumbs(c ? [[s.name, '/' + s.page], [t.name, `/${t.slug}.html`], [c.name, '']] : [[s.name, '/' + s.page], [t.name, '']]);
    const items = t.items.map(x => `<li>${esc(x)}</li>`).join('');
    const faq = [];
    if (c) {
        faq.push([`Ile kosztuje ${lcFirst(t.name)} ${c.in}?`, `Cena zależy od ilości rzeczy, piętra, windy i dojazdu.${price ? ` Orientacyjnie ${price}.` : ''} Wypełnij formularz albo wyślij zdjęcia na WhatsApp, a dokładną cenę dostaniesz do 24 godzin. Dojazd do ${c.gen}: ${fmtDist(c)}.`]);
        faq.push([`Jak szybko przyjedziecie ${c.in}?`, cityAccess(c)]);
        faq.push(t.faq[pick(file, t.faq.map((_, i) => i))]);
        if (c.near && c.near.length) faq.push([`Czy dojeżdżacie też do okolic ${c.gen}?`, `Tak, m.in. do: ${list(c.near)}.`]);
    } else {
        faq.push([`Ile kosztuje ${lcFirst(t.name)}?`, `Cena zależy od ilości rzeczy, piętra, windy i odległości od Słupska.${price ? ` Orientacyjnie ${price} w Słupsku i okolicy.` : ''} Dokładną cenę wyślemy do 24 godzin od wypełnienia formularza.`]);
        faq.push(...t.faq);
    }
    const [faqh, faqld] = faqBlock(faq);
    const reviews = pickReviews({ places: c ? [c.name] : [], service: s.review, limit: c ? 1 : 2, key: file });

    // Linki: ta sama rzecz w innych miastach, usługa w tym mieście, powiązane rzeczy, gminy.
    let where = '';
    if (t.cities) where = cityPages.filter(k => k !== key).map(k => chip(`/${t.slug}-${k}.html`, `${t.name} ${C[k].name}`)).join('');
    else where = cityPages.map(k => chip(`/${s.city}-${k}.html`, `${s.h1city} ${C[k].name}`)).join('');
    const related = (t.related || []).map(r => thingBySlug[r]).filter(Boolean);
    const placeLinks = (c ? placesNearCity(key) : db().places).map(p => chip(`/uslugi-${p.slug}.html`, p.name)).join('');

    const localText = c ? thingLocalText(t, c, file) : '';
    const keywords = `<p class="muted small">Klienci szukają tej usługi także jako: ${esc(list(t.keywords.map(k => c ? `${k} ${c.name}` : k)))}.</p>`;

    const body = `
${cr}
<section class="page-hero"><div class="wrap twocol">
  <div><h1 class="h1">${esc(h1)}</h1><p class="lead">${esc(c ? t.desc : t.lead)}</p>
    <div class="ctas"><a class="btn btn-mint" href="${q}">${c ? `Wyceń w ${esc(c.loc)}` : 'Wyceń zlecenie'}</a><a class="btn btn-ghost" href="tel:${TELH}"><i class="fa-solid fa-phone"></i>${TEL}</a><a class="btn btn-wa" href="${WA}" rel="noopener" target="_blank"><i class="fa-brands fa-whatsapp"></i>Zdjęcia na WhatsApp</a></div>
    ${c ? facts(c, price) : `<div class="facts"><div><b>do 24 h</b><span>czas na wycenę</span></div><div><b>${price ? esc(price) : '5,0 ★'}</b><span>${price ? 'cena orientacyjna' : `${totalReviews()} opinii`}</span></div><div><b>Pomorze</b><span>z bazy w Słupsku</span></div></div>`}</div>
  ${c ? zoneAside(c) : `<aside><div class="card"><h2 class="h3" style="margin-bottom:12px">Jak to działa</h2><div class="terms" style="margin-top:0">
    <div><i class="fa-solid fa-list-check"></i><div><b>Opisujesz zlecenie</b><span>Formularz albo zdjęcia na WhatsApp.</span></div></div>
    <div><i class="fa-solid fa-clock"></i><div><b>Wycena do 24 h</b><span>SMS z ceną, bez dopłat na miejscu.</span></div></div>
    <div><i class="fa-solid fa-circle-check"></i><div><b>Przyjeżdżamy i wynosimy</b><span>Z każdego piętra, w ustalonym terminie.</span></div></div></div></div></aside>`}
</div></section>
<section class="sec tight" style="padding-top:56px"><div class="wrap twocol">
  <div class="prose">
    ${localText}
    <h2${c ? '' : ' style="margin-top:0"'}>Co zabieramy i robimy</h2><ul>${items}</ul>
    ${c ? `<p>Jak się przygotować i co jeszcze zabieramy: zobacz <a href="/${t.slug}.html">${esc(t.name)} — informacje ogólne</a>.</p>` : `<h2>Jak się przygotować</h2><p>${esc(t.how)}</p>`}
    ${t.wystawka ? wystawkaBlock(c, { full: !c && t.slug === 'wywoz-gabarytow', key: file, agd: /lodowki|pralki|agd|rtv/.test(t.slug) }) : ''}
    ${!c && t.slug === 'przeprowadzka-biura' ? '<p>Prowadzisz firmę? Zobacz <a href="/dla-firm.html">całą ofertę dla firm</a>, <a href="/dla-biur-i-urzedow.html">usługi dla biur i urzędów</a> oraz <a href="/relokacja-magazynu.html">relokację magazynu</a>.</p>' : ''}
    ${!c && t.sections ? t.sections.map(([h, p]) => `<h2>${esc(h)}</h2><p>${esc(p)}</p>`).join('') : ''}
    <h2>Pytania</h2>${faqh}
    ${keywords}
  </div>
  <aside><div class="card"><h2 class="h3" style="margin-bottom:10px">Wycena do 24 h</h2><p class="muted small" style="margin-bottom:16px">Bezpłatnie i bez zobowiązań. Cena na piśmie, bez dopłat na miejscu.</p><a class="btn btn-mint" style="width:100%" href="${q}">Wyceń zlecenie</a></div>
    <div>${reviewCards(reviews)}</div></aside>
</div></section>
${realizationsSection(ctx.realizations, c ? `Realizacje ${c.in}` : 'Realizacje')}
<section class="sec tight"><div class="wrap">
  ${c ? `<h2 class="h3" style="margin-bottom:14px">Więcej ${esc(c.in)}</h2><div class="linkgrid">${chip(`/${s.city}-${key}.html`, `${s.h1city} ${c.name}`)}${chip(`/uslugi-${key}.html`, `Wszystkie usługi: ${c.name}`)}${chip(`/${t.slug}.html`, t.name + ' — informacje ogólne')}</div>` : ''}
  <h2 class="h3" style="margin:${c ? '34px' : '0'} 0 14px">${t.cities ? `${esc(t.name)} w innych miastach` : 'Gdzie działamy'}</h2><div class="linkgrid">${where}</div>
  ${related.length ? `<h2 class="h3" style="margin:34px 0 14px">Zobacz też</h2><div class="linkgrid">${thingChips(related, key)}</div>` : ''}
  ${placeLinks ? `<h2 class="h3" style="margin:34px 0 14px">${c ? `Gminy i wsie w okolicy ${esc(c.gen)}` : 'Mniejsze miejscowości i gminy'}</h2><div class="linkgrid">${placeLinks}</div>` : ''}
</div></section>
${finalCta(`${h1}: wycena do 24 h`, q)}
`;
    const area = c ? { '@type': 'City', name: c.name } : cityPages.map(k => ({ '@type': 'City', name: C[k].name }));
    const title = c ? `${t.h1} ${c.name} — z wyniesieniem, wycena do 24 h | RevSerwis` : `${t.title} | RevSerwis`;
    const desc = c ? `${t.h1} ${c.in}: ${lcFirst(t.desc)}${price ? ` Cena ${price}.` : ''} ${fmtDist(c)}.` : `${t.desc}${price ? ` Cena ${price}.` : ''} Słupsk, Ustka, Lębork, Bytów, Darłowo, Miastko i okolice.`;
    return page({ file, title, desc, ld: [serviceLd(h1, s, area, file), crld, faqld], body });
}

function thingLocalText(t, c, file) {
    const a = cityAccess(c);
    const p1 = pick(file, [
        `${t.name} ${c.in}: przyjeżdżamy z bazy w Słupsku, ${fmtDist(c)}. ${a}`,
        `Zlecenia typu „${lcFirst(t.name)}” ${c.in} wyceniamy na podstawie zdjęć albo krótkiego opisu, zwykle w kilka godzin. ${a}`,
        `${a} ${t.name} ${c.in} często łączymy z innymi rzeczami do wywozu lub przewozu, co obniża cenę jednej rzeczy.`
    ]);
    const p2 = pick(file + '#', [`Zabudowa ${c.in} to ${c.housing}, więc przy wycenie pytamy o piętro, windę i dojście do budynku.`, '', `Przy wycenie zapytamy o piętro, windę i to, czy bus podjedzie pod budynek.`]);
    return `<h2>${esc(t.name)} ${esc(c.in)}</h2><p>${esc(p1)}</p>${p2 ? `<p>${esc(p2)}</p>` : ''}`;
}

/* ------------------------------------------------------------------ */
/* API modułu                                                           */
/* ------------------------------------------------------------------ */

/** Opis strony dla adresu „/plik.html” albo null, gdy to nie jest strona tego modułu. */
function resolve(pathname) {
    const file = String(pathname || '').replace(/^\/+/, '');
    const d = db().routes.get(file);
    return d ? { file, ...d } : null;
}

/** Realizacje w RevMi mają nazwę usługi głównej — dla stron B2B bierzemy usługę o tej samej etykiecie opinii. */
const b2bRealService = b => (db().services.find(s => s.review === b.review) || db().services.find(s => s.name.startsWith(b.review)) || {}).name || '';

/** Dla jakich miejscowości i usługi szukać realizacji z RevMi (warstwa trasy pyta bazę). */
function realizationQuery(desc) {
    const { C, svcByKey } = db();
    switch (desc.type) {
        case 'svcCity': return { places: [C[desc.key].name], service: desc.s.name };
        case 'cityHub': return { places: [C[desc.key].name], service: '' };
        case 'place': return { places: [desc.p.name, ...(desc.p.villages || [])], service: '' };
        case 'thing': return { places: [], service: svcByKey[desc.t.service].name };
        case 'thingCity': return { places: [C[desc.key].name], service: svcByKey[desc.t.service].name };
        case 'b2bCity': return { places: [C[desc.key].name], service: b2bRealService(desc.b) };
        case 'b2bService':
        case 'b2bIndustry': return { places: [], service: b2bRealService(desc.b) };
        default: return { places: [], service: '' };
    }
}

/**
 * Wyrenderuj stronę. ctx: { prices: [{ name, price, unit }], realizations: [realizationView…] } — oba opcjonalne.
 * Zwraca HTML albo null.
 */
function render(pathnameOrDesc, ctx = {}) {
    const desc = typeof pathnameOrDesc === 'string' ? resolve(pathnameOrDesc) : pathnameOrDesc;
    if (!desc) return null;
    const c = { prices: ctx.prices || [], realizations: ctx.realizations || [] };
    switch (desc.type) {
        case 'svcCity': return renderSvcCity(desc, c, desc.file);
        case 'cityHub': return renderCityHub(desc, c, desc.file);
        case 'place': return renderPlace(desc, c, desc.file);
        case 'thing': return renderThing(desc, c, desc.file);
        case 'thingCity': return renderThing(desc, c, desc.file);
        case 'b2bService':
        case 'b2bCity':
        case 'b2bIndustry': return b2bViews()[desc.type](desc, c, desc.file, db());
        default: return null;
    }
}

/** Wszystkie adresy stron tego modułu. */
const allFiles = () => [...db().routes.keys()];

/** Czy jest hub miasta lub gminy (dla starych przekierowań). */
const hasHub = slug => db().routes.has(`uslugi-${slug}.html`);

/** sitemap.xml: strony statyczne z Public/ + strony serwera. */
function sitemapXml(staticFiles, lastmod) {
    const day = lastmod || new Date().toISOString().slice(0, 10);
    const skip = new Set(['404.html', 'konto.html', 'konto-firma.html']);
    const statics = staticFiles.filter(f => f.endsWith('.html') && !skip.has(f) && !/^google[0-9a-f]+\.html$/.test(f)).sort();
    const prioStatic = { 'index.html': '1.0', 'wycena.html': '0.9', 'polityka-prywatnosci.html': '0.2' };
    const rows = [];
    const addRow = (file, p) => rows.push(`  <url><loc>${BASE}/${file === 'index.html' ? '' : file}</loc><lastmod>${day}</lastmod><priority>${p}</priority></url>`);
    if (statics.includes('index.html')) addRow('index.html', '1.0');
    for (const f of statics) if (f !== 'index.html') addRow(f, prioStatic[f] || '0.8');
    for (const [file, d] of db().routes) {
        if (statics.includes(file)) continue;
        if (d.type.startsWith('b2b')) { addRow(file, d.type === 'b2bCity' ? '0.6' : '0.8'); continue; }
        const local = d.type === 'place' || d.type === 'thing' || d.type === 'thingCity' || (d.key && LOCAL_TIERS.has(db().C[d.key].tier));
        addRow(file, d.type === 'thing' ? '0.7' : local ? '0.6' : '0.5');
    }
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join('\n')}\n</urlset>\n`;
}

/**
 * Lista fraz, na które celują strony (do Search Console i Google Ads): fraza, adres strony.
 * Frazy rzeczy × miejscowości trafiają do stron rzeczy w mieście albo do stron usług w mieście / gmin.
 */
function keywordRows() {
    const { C, things, places, services, cityPages, order } = db();
    const rows = [];
    const local = order.filter(k => LOCAL_TIERS.has(C[k].tier));
    for (const t of things) {
        for (const kw of t.keywords) {
            rows.push([kw, `/${t.slug}.html`]);
            for (const k of local) rows.push([`${kw} ${C[k].name}`, t.cities && cityPages.includes(k) ? `/${t.slug}-${k}.html` : `/${db().svcByKey[t.service].city}-${k}.html`]);
            for (const p of places) rows.push([`${kw} ${p.name}`, `/uslugi-${p.slug}.html`]);
        }
    }
    for (const s of services) {
        for (const k of order) rows.push([`${s.h1city.toLowerCase()} ${C[k].name}`, `/${s.city}-${k}.html`]);
        for (const p of places) rows.push([`${s.h1city.toLowerCase()} ${p.name}`, `/uslugi-${p.slug}.html`]);
    }
    rows.push(...b2bKeywords(db().b2b, C));
    const seen = new Set();
    return rows.filter(([kw]) => { const k = kw.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
}

module.exports = { load, resolve, render, realizationQuery, allFiles, hasHub, sitemapXml, keywordRows, priceFor, pickReviews, esc, BASE };
