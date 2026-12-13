'use strict';

/**
 * RevSerwis 2027 — publiczne API strony:
 *  - GET /api/strona/tresci   pasek ogłoszeń (w swoim okresie) i cennik „Ile to kosztuje?” (widoczne pozycje).
 * Treści edytuje się w RevMi → „Strona i cennik” (src/routes/admin-v27.js).
 */
const express = require('express');
const { SiteContent } = require('../models-v27');
const { publicView } = require('../../lib/site-content');
const { asyncRoute } = require('../utils');

const router = express.Router();

let cache = null;
let cacheAt = 0;
const TTL = 30_000;

async function loadContent() {
    const doc = await SiteContent.findOne({ key: 'main' }).select('data').lean();
    return doc?.data || null;
}

/** Wywoływane po zapisie w RevMi, żeby zmiana była od razu widoczna. */
function invalidate() { cache = null; cacheAt = 0; }

router.get('/strona/tresci', asyncRoute(async (req, res) => {
    if (!cache || Date.now() - cacheAt > TTL) {
        cache = await loadContent();
        cacheAt = Date.now();
    }
    res.set('Cache-Control', 'public, max-age=30');
    res.json({ success: true, ...publicView(cache) });
}));

module.exports = router;
module.exports.invalidate = invalidate;
