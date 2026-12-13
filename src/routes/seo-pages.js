'use strict';

/**
 * Strony lokalnego SEO generowane przez serwer (lib/seo) + sitemap.xml.
 *  - GET /<usluga>-<miasto>.html, /uslugi-<miasto|gmina>.html, /<rzecz>.html, /<rzecz>-<miasto>.html
 *  - adres bez „.html” → przekierowanie 301 na wersję z „.html” (jeden adres kanoniczny)
 *  - GET /sitemap.xml  strony statyczne z Public/ + strony serwera
 *
 * Do treści dokładamy dane z RevMi: ceny „od” z „Strona i cennik” (gdy cennik jest włączony)
 * oraz opublikowane realizacje z danej miejscowości. Bez bazy (np. testy) strony działają bez nich.
 */
const fs = require('fs');
const seo = require('../../lib/seo');
const { publicView } = require('../../lib/site-content');

const TTL = 5 * 60_000;
const STARTED = new Date().toISOString().slice(0, 10);

function dbReady() {
    try { return require('mongoose').connection.readyState === 1; } catch { return false; }
}

/** Zapytanie do bazy z limitem czasu — strona nigdy nie czeka dłużej niż 1,5 s na dane z RevMi. */
function withTimeout(promise, ms = 1500) {
    return Promise.race([promise, new Promise(resolve => setTimeout(() => resolve(null), ms))]).catch(() => null);
}

let priceCache = { at: 0, items: [] };
async function loadPrices() {
    if (Date.now() - priceCache.at < TTL) return priceCache.items;
    let items = [];
    if (dbReady()) {
        const { SiteContent } = require('../models-v27');
        const doc = await withTimeout(SiteContent.findOne({ key: 'main' }).select('data').lean());
        const view = publicView(doc?.data || null);
        items = view.pricing ? view.pricing.items : [];
    }
    priceCache = { at: Date.now(), items };
    return items;
}

const realCache = new Map();
const escRx = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function loadRealizations({ places, service }) {
    if (!dbReady()) return [];
    const key = places.join('|') + '#' + service;
    const hit = realCache.get(key);
    if (hit && Date.now() - hit.at < TTL) return hit.items;
    const { Realization } = require('../models-v13');
    const { realizationView } = require('./public-v13');
    const filter = { published: true };
    if (places.length) filter.city = { $in: places.map(p => new RegExp('^\\s*' + escRx(p) + '\\s*$', 'i')) };
    else if (service) filter.service = service;
    else return [];
    const list = await withTimeout(Realization.find(filter).sort({ featured: -1, sort: -1, createdAt: -1 }).limit(12).lean());
    let items = (list || []).map(realizationView);
    if (service) items.sort((a, b) => (b.service === service) - (a.service === service));
    items = items.slice(0, 3);
    realCache.set(key, { at: Date.now(), items });
    if (realCache.size > 500) realCache.delete(realCache.keys().next().value);
    return items;
}

function createSeoPages({ publicDir }) {
    async function page(req, res, next) {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();
        const p = req.path;
        if (!p.endsWith('.html')) {
            if (p.length > 1 && seo.resolve(p + '.html')) {
                const qs = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
                return res.redirect(301, p + '.html' + qs);
            }
            return next();
        }
        const desc = seo.resolve(p);
        if (!desc) return next();
        try {
            const [prices, realizations] = await Promise.all([loadPrices(), loadRealizations(seo.realizationQuery(desc))]);
            const html = seo.render(desc, { prices, realizations });
            res.setHeader('Cache-Control', 'no-cache');
            res.type('html').send(html);
        } catch (e) {
            next(e);
        }
    }

    function sitemap(req, res, next) {
        try {
            const files = fs.readdirSync(publicDir).filter(f => f.endsWith('.html'));
            res.setHeader('Cache-Control', 'public, max-age=3600');
            res.type('application/xml').send(seo.sitemapXml(files, STARTED));
        } catch (e) {
            next(e);
        }
    }

    return { page, sitemap };
}

module.exports = { createSeoPages };
