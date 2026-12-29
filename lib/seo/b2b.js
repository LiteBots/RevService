'use strict';

/**
 * Podstrony dla firm (17.0): usługi B2B, usługi B2B × miasto i branże.
 * Treści: scripts/site-v13/b2b-uslugi.json i b2b-branze.json. Formularz: scripts/site-v13/b2b-form.html
 * (ten sam plik wstawia build.pl na stronę „Dla firm”).
 * Wspólne elementy strony (okruszki, FAQ, opinie, realizacje) przychodzą z lib/seo/index.js w obiekcie `ui`.
 */
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', '..', 'scripts', 'site-v13');
const PDF = '/oferta-revserwis-dla-firm.pdf';

function loadB2b() {
    const read = f => fs.readFileSync(path.join(DATA_DIR, f), 'utf8');
    const u = JSON.parse(read('b2b-uslugi.json'));
    const industries = JSON.parse(read('b2b-branze.json')).industries;
    const bySlug = Object.fromEntries(u.services.map(s => [s.slug, s]));
    for (const x of [...u.services.flatMap(s => s.related), ...industries.flatMap(i => i.services)]) {
        if (!bySlug[x]) throw new Error(`lib/seo/b2b: nieznana usługa ${x}`);
    }
    const indBySlug = Object.fromEntries(industries.map(i => [i.slug, i]));
    for (const x of u.services.flatMap(s => s.industries)) if (!indBySlug[x]) throw new Error(`lib/seo/b2b: nieznana branża ${x}`);
    for (const s of u.services) if (s.cities) for (const k of u.cities) if (!s.local || !s.local[k]) throw new Error(`lib/seo/b2b: brak tekstu ${s.slug} / ${k}`);
    return { services: u.services, industries, cities: u.cities, bySlug, indBySlug, form: read('b2b-form.html') };
}

/** Adresy stron B2B → opis dla lib/seo. */
function b2bRoutes(b2b) {
    const out = [];
    for (const s of b2b.services) {
        out.push([`${s.slug}.html`, { type: 'b2bService', b: s }]);
        if (s.cities) for (const key of b2b.cities) out.push([`${s.slug}-${key}.html`, { type: 'b2bCity', b: s, key }]);
    }
    for (const i of b2b.industries) out.push([`${i.slug}.html`, { type: 'b2bIndustry', b: i }]);
    return out;
}

function createB2bRenderer(ui) {
    const { esc, chip, crumbs, faqBlock, lcFirst, list, pick, BASE, TEL, TELH, WA } = ui;
    const ul = items => `<ul>${items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
    const h3 = (t, first) => `<h2 class="h3" style="margin:${first ? '0' : '34px'} 0 14px">${esc(t)}</h2>`;
    const svcChips = (slugs, b2b) => slugs.map(x => chip(`/${x}.html`, b2b.bySlug[x].name, b2b.bySlug[x].icon)).join('');
    const askHref = (s, c) => `/dla-firm.html?usluga=${s.slug}&amp;miasto=${encodeURIComponent(c.name)}#zapytanie`;

    /** Formularz B2B. selected: nazwa usługi zaznaczona na starcie. */
    function form(b2b, selected) {
        const opts = [...b2b.services.map(s => [s.name, s.slug]), ['Przeprowadzka firmy', 'przeprowadzka-biura'], ['Kilka usług / inne', 'inne']]
            .map(([n, slug]) => `<option data-slug="${slug}"${n === selected ? ' selected' : ''}>${esc(n)}</option>`).join('');
        return b2b.form.replace('{{OPTIONS}}', () => opts);
    }

    const terms = `<div class="card"><h2 class="h3">Warunki dla firm</h2><div class="terms">
    <div><i class="fa-solid fa-receipt"></i><div><b>Faktura VAT</b><span>Za zlecenie albo jedna faktura miesięczna.</span></div></div>
    <div><i class="fa-solid fa-user-tie"></i><div><b>Jeden opiekun</b><span>Jeden numer telefonu do wszystkich zleceń.</span></div></div>
    <div><i class="fa-solid fa-camera"></i><div><b>Zdjęcia po pracy</b><span>Raport, który możesz przekazać dalej.</span></div></div>
    <div><i class="fa-solid fa-file-signature"></i><div><b>Umowa ramowa</b><span>Stałe stawki przy regularnych zleceniach.</span></div></div></div>
    <a class="btn btn-ghost" style="width:100%;margin-top:22px" href="${PDF}" target="_blank" rel="noopener"><i class="fa-solid fa-file-pdf"></i>Oferta dla firm (PDF)</a></div>`;

    const ctas = href => `<div class="ctas"><a class="btn btn-mint" href="${href}">Zapytaj o ofertę</a><a class="btn btn-ghost" href="tel:${TELH}"><i class="fa-solid fa-phone"></i>${TEL}</a><a class="btn btn-wa" href="${WA}" rel="noopener" target="_blank"><i class="fa-brands fa-whatsapp"></i>Zdjęcia na WhatsApp</a></div>`;
    const final = (title, href) => `<section class="final"><div class="wrap"><div class="box"><div><h2>${esc(title)}</h2><p>Opisz zlecenie, a odpowiemy w ciągu jednego dnia roboczego. Pilne sprawy: ${TEL}.</p></div><a class="btn btn-dark" href="${href}">Zapytaj o ofertę</a></div></div></section>`;
    const formSection = (b2b, selected) => `<section class="sec tight" id="zapytanie"><div class="wrap twocol">${form(b2b, selected)}<aside>${terms}</aside></div></section>`;
    const serviceLd = (name, type, area, file) => ({ '@context': 'https://schema.org', '@type': 'Service', name, serviceType: type, provider: { '@id': `${BASE}/#organization` }, audience: { '@type': 'BusinessAudience' }, areaServed: area, url: `${BASE}/${file}` });
    const regions = ['województwo pomorskie', 'województwo zachodniopomorskie'].map(name => ({ '@type': 'AdministrativeArea', name }));

    function renderService({ b }, ctx, file, db) {
        const { b2b, C } = db;
        const [cr, crld] = crumbs([['Dla firm', '/dla-firm.html'], [b.name, '']]);
        const [faqh, faqld] = faqBlock(b.faq);
        const cities = b.cities ? b2b.cities.map(k => chip(`/${b.slug}-${k}.html`, `${b.name} ${C[k].name}`)).join('') : '';
        const body = `
${cr}
<section class="page-hero"><div class="wrap"><h1 class="h1">${esc(b.h1)}</h1><p class="lead">${esc(b.lead)}</p>${ctas('#zapytanie')}</div></section>
<section class="sec tight" style="padding-top:56px"><div class="wrap">
  <h2 class="h2" style="margin-bottom:28px">Jak możemy to zrobić</h2>
  <div class="grid2">${b.variants.map(([t, d]) => `<div class="card"><h3 class="h3" style="margin-bottom:8px">${esc(t)}</h3><p class="muted">${esc(d)}</p></div>`).join('')}</div>
</div></section>
<section class="sec tight"><div class="wrap twocol">
  <div class="prose">
    <h2 style="margin-top:0">Co obejmuje usługa</h2>${ul(b.items)}
    <h2>Od czego zależy cena</h2>${ul(b.factors)}
    <h2>Co przygotować do wyceny</h2><p>${esc(b.prepare)}</p>
    <h2>Pytania</h2>${faqh}
  </div>
  <aside><div>${ui.reviewCards(ui.pickReviews({ service: b.review, limit: 2, key: file }))}</div></aside>
</div></section>
${ui.realizationsSection(ctx.realizations, 'Realizacje')}
${formSection(b2b, b.name)}
<section class="sec tight"><div class="wrap">
  ${h3('Dla kogo', true)}<div class="linkgrid">${b.industries.map(x => chip(`/${x}.html`, b2b.indBySlug[x].name, b2b.indBySlug[x].icon)).join('')}</div>
  ${cities ? `${h3('W Twoim mieście')}<div class="linkgrid">${cities}</div>` : ''}
  ${h3('Zobacz też')}<div class="linkgrid">${svcChips(b.related, b2b)}${chip('/dla-firm.html', 'Cała oferta dla firm')}</div>
</div></section>
`;
        return ui.page({ file, title: `${b.title} | RevSerwis`, desc: b.desc, active: 'firmy', ld: [serviceLd(b.h1, b.name, regions, file), crld, faqld], body });
    }

    function renderCity({ b, key }, ctx, file, db) {
        const { b2b, C } = db;
        const c = C[key];
        const h1 = `${b.h1} ${c.name}`;
        const href = askHref(b, c);
        const [cr, crld] = crumbs([['Dla firm', '/dla-firm.html'], [b.name, `/${b.slug}.html`], [c.name, '']]);
        // Na stronie miasta pokazujemy wybrany fragment zakresu; pełny opis jest na stronie ogólnej.
        const at = pick(file, b.items.map((_, i) => i));
        const items = [0, 1, 2, 3].map(i => b.items[(at + i) % b.items.length]);
        const [vt, vd] = pick(file + '#w', b.variants);
        const faq = [
            [`Ile kosztuje ${lcFirst(b.name)} ${c.in}?`, `Podaj zakres i termin, a przygotujemy cenę za całe zlecenie razem z dojazdem do ${c.gen} (${ui.fmtDist(c)}).`],
            pick(file + '#f', b.faq)
        ];
        if (c.near && c.near.length) faq.push([`Czy przyjeżdżacie do firm w okolicach ${c.gen}?`, `Tak, między innymi do: ${list(c.near.slice(0, 7))}.`]);
        const [faqh, faqld] = faqBlock(faq);
        const others = b2b.services.filter(s => s !== b);
        const body = `
${cr}
<section class="page-hero"><div class="wrap twocol">
  <div><h1 class="h1">${esc(h1)}</h1><p class="lead">${esc(b.short)} Dla firm ${esc(c.in)} i okolicy.</p>${ctas(href)}</div>
  ${ui.zoneAside(c)}
</div></section>
<section class="sec tight" style="padding-top:56px"><div class="wrap twocol">
  <div class="prose">
    <h2 style="margin-top:0">${esc(b.name)} ${esc(c.in)}</h2><p>${esc(b.local[key])}</p>
    <h2>Co możesz zlecić</h2>${ul(items)}<p>Pełny zakres, warianty i sposób przygotowania zlecenia opisujemy na stronie <a href="/${b.slug}.html">${esc(lcFirst(b.name))}</a>.</p>
    <h3>${esc(vt)}</h3><p>${esc(vd)}</p>
    <h2>Pytania</h2>${faqh}
  </div>
  <aside><div>${ui.reviewCards(ui.pickReviews({ places: [c.name], service: b.review, limit: 1, key: file }))}</div></aside>
</div></section>
${ui.realizationsSection(ctx.realizations, `Realizacje ${c.in}`)}
<section class="sec tight"><div class="wrap">
  ${h3(`Dla firm ${c.in}`, true)}<div class="linkgrid">${others.map(s => s.cities ? chip(`/${s.slug}-${key}.html`, `${s.name} ${c.name}`) : chip(`/${s.slug}.html`, s.name)).join('')}${chip(`/uslugi-${key}.html`, `Wszystkie usługi: ${c.name}`)}</div>
  ${h3(`${b.name} w innych miastach`)}<div class="linkgrid">${b2b.cities.filter(k => k !== key).map(k => chip(`/${b.slug}-${k}.html`, `${b.name} ${C[k].name}`)).join('')}</div>
</div></section>
${final(`${h1}: zapytaj o ofertę`, href)}
`;
        return ui.page({ file, title: `${h1} — dla firm, faktura VAT | RevSerwis`, desc: `${h1}. ${b.short} Dojazd: ${ui.fmtDist(c)}. Wycena całego zlecenia i faktura VAT.`, active: 'firmy', ld: [serviceLd(h1, b.name, { '@type': 'City', name: c.name }, file), crld, faqld], body });
    }

    function renderIndustry({ b }, ctx, file, db) {
        const { b2b } = db;
        const [cr, crld] = crumbs([['Dla firm', '/dla-firm.html'], [b.name, '']]);
        const [faqh, faqld] = faqBlock(b.faq);
        const idx = b2b.industries.indexOf(b);
        const others = [1, 2, 3, 4, 5].map(i => b2b.industries[(idx + i) % b2b.industries.length]);
        const body = `
${cr}
<section class="page-hero"><div class="wrap"><h1 class="h1">${esc(b.h1)}</h1><p class="lead">${esc(b.lead)}</p>${ctas('#zapytanie')}</div></section>
<section class="sec tight" style="padding-top:56px"><div class="wrap">
  <h2 class="h2" style="margin-bottom:28px">W czym pomagamy</h2>
  <div class="grid2">${b.needs.map(([t, d]) => `<div class="card"><h3 class="h3" style="margin-bottom:8px">${esc(t)}</h3><p class="muted">${esc(d)}</p></div>`).join('')}</div>
</div></section>
<section class="sec tight"><div class="wrap twocol">
  <div class="prose">
    <h2 style="margin-top:0">Co możesz zlecić</h2>${ul(b.package)}
    <h2>Przykładowy przebieg zlecenia</h2><p>${esc(b.example)}</p>
    <h2>Pytania</h2>${faqh}
  </div>
  <aside><div>${ui.reviewCards(ui.pickReviews({ service: b.review, limit: 1, key: file }))}</div></aside>
</div></section>
${ui.realizationsSection(ctx.realizations, 'Realizacje')}
${formSection(b2b, '')}
<section class="sec tight"><div class="wrap">
  ${h3('Usługi dla tej branży', true)}<div class="linkgrid">${svcChips(b.services, b2b)}${(b.links || []).map(([u, t]) => chip(u, t)).join('')}</div>
  ${h3('Inne branże')}<div class="linkgrid">${others.map(i => chip(`/${i.slug}.html`, i.name, i.icon)).join('')}${chip('/dla-firm.html', 'Cała oferta dla firm')}</div>
</div></section>
`;
        return ui.page({ file, title: `${b.title} | RevSerwis`, desc: b.desc, active: 'firmy', ld: [serviceLd(b.h1, b.name, regions, file), crld, faqld], body });
    }

    /** Linki do stron B2B na stronie miasta (hub). */
    const cityLinks = (b2b, key, C) => b2b.cities.includes(key)
        ? b2b.services.filter(s => s.cities).map(s => chip(`/${s.slug}-${key}.html`, `${s.name} ${C[key].name}`, s.icon)).join('') : '';

    return { b2bService: renderService, b2bCity: renderCity, b2bIndustry: renderIndustry, cityLinks };
}

/** Frazy B2B do docs/frazy-seo.csv: [fraza, adres]. */
function b2bKeywords(b2b, C) {
    const rows = [];
    for (const s of b2b.services) for (const kw of s.keywords) {
        rows.push([kw, `/${s.slug}.html`]);
        if (s.cities) for (const k of b2b.cities) rows.push([`${kw} ${C[k].name}`, `/${s.slug}-${k}.html`]);
    }
    for (const i of b2b.industries) for (const kw of i.keywords) rows.push([kw, `/${i.slug}.html`]);
    return rows;
}

module.exports = { loadB2b, b2bRoutes, createB2bRenderer, b2bKeywords };
