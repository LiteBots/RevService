'use strict';

/**
 * RevMi 2027 — API pod /api/v27:
 *  - GET  /v27/strona                 treści strony (pasek ogłoszeń, cennik) + historia zmian
 *  - PUT  /v27/strona                 zapis (sprawdzany w lib/site-content.js), od razu widoczny na stronie
 *  - POST /v27/strona/przywroc/:i     przywróć wersję z historii
 *  - GET  /v27/analityka?zakres=…     przychód/koszty 12 mies. + prognoza, lejek, źródła, działy, ekipy, godziny zapytań
 * Uprawnienia: lib/v11-input.js → ROUTE_PERMS (/v27/strona = „sales”, /v27/analityka = „finance”).
 */
const express = require('express');
const { Task, Expense } = require('../models');
const { SiteContent } = require('../models-v27');
const SC = require('../../lib/site-content');
const AN = require('../../lib/analytics-2027');
const publicV27 = require('./public-v27');
const { requireAdmin } = require('../middleware/auth');
const { asyncRoute, httpError } = require('../utils');
const { recordActivity } = require('../services/activity');

const router = express.Router();
const HISTORY = 20;

/* ================================================================== */
/* Strona i cennik                                                      */
/* ================================================================== */

const historyView = doc => (doc?.history || []).map((h, i) => ({ i, at: h.at, by: h.by })).reverse();

router.get('/v27/strona', requireAdmin, asyncRoute(async (req, res) => {
    const doc = await SiteContent.findOne({ key: 'main' }).lean();
    res.json({
        success: true,
        content: SC.withDefaults(doc?.data),
        updatedAt: doc?.updatedAt || null,
        updatedBy: doc?.updatedBy || '',
        history: historyView(doc),
        icons: SC.PRICE_ICONS,
        units: SC.UNITS,
        maxItems: SC.MAX_ITEMS,
        preview: SC.publicView(doc?.data)
    });
}));

async function saveContent(req, data) {
    const by = String(req.user?.name || 'RevMi').slice(0, 140);
    const prev = await SiteContent.findOne({ key: 'main' }).lean();
    const update = { $set: { data, updatedBy: by } };
    if (prev?.data) update.$push = { history: { $each: [{ at: prev.updatedAt || new Date(), by: prev.updatedBy || '', data: prev.data }], $slice: -HISTORY } };
    const doc = await SiteContent.findOneAndUpdate({ key: 'main' }, update, { upsert: true, new: true, setDefaultsOnInsert: true }).lean();
    publicV27.invalidate();
    await recordActivity('site_updated', 'Zmieniono treści strony (pasek / cennik)', 'SiteContent', doc?._id || null, by);
    return doc;
}

router.put('/v27/strona', requireAdmin, asyncRoute(async (req, res) => {
    let data;
    try { data = SC.sanitizeContent(req.body || {}); }
    catch (e) { throw httpError(e.status || 400, e.message); }
    const doc = await saveContent(req, data);
    res.json({ success: true, content: data, updatedAt: doc.updatedAt, history: historyView(doc), preview: SC.publicView(data) });
}));

router.post('/v27/strona/przywroc/:i', requireAdmin, asyncRoute(async (req, res) => {
    const doc = await SiteContent.findOne({ key: 'main' }).lean();
    const i = Number(req.params.i);
    const h = Number.isInteger(i) ? doc?.history?.[i] : null;
    if (!h?.data) throw httpError(404, 'Nie ma takiej wersji');
    const data = SC.withDefaults(h.data);
    const saved = await saveContent(req, data);
    res.json({ success: true, content: data, updatedAt: saved.updatedAt, history: historyView(saved), preview: SC.publicView(data) });
}));

/* ================================================================== */
/* Analityka                                                            */
/* ================================================================== */

const RANGES = { '7d': 7, '30d': 30, '90d': 90, '365d': 365 };
const priceExpr = { $ifNull: ['$finalPrice', '$price'] };
const tz = AN.TZ;

/** Granice okresu: bieżący (od – do) i poprzedni tej samej długości. */
function periodOf(range, now = new Date()) {
    if (range === 'miesiac') {
        const [y, m] = AN.monthKey(now).split('-').map(Number);
        const from = new Date(Date.UTC(y, m - 1, 1) - 2 * 3_600_000); // ~północ w Polsce (zapas na strefę)
        const prevFrom = new Date(Date.UTC(y, m - 2, 1) - 2 * 3_600_000);
        return { from, to: now, prevFrom, prevTo: new Date(prevFrom.getTime() + (now - from)) };
    }
    const days = RANGES[range] || 30;
    const from = new Date(now.getTime() - days * 86_400_000);
    return { from, to: now, prevFrom: new Date(from.getTime() - days * 86_400_000), prevTo: from };
}

async function periodStats(from, to) {
    const [rev] = await Task.aggregate([
        { $match: { status: 'completed', completedAt: { $gte: from, $lt: to } } },
        { $group: { _id: null, total: { $sum: priceExpr }, count: { $sum: 1 } } }
    ]);
    const [cost] = await Expense.aggregate([
        { $match: { date: { $gte: from, $lt: to } } },
        { $group: { _id: null, total: { $sum: '$price' } } }
    ]);
    const inquiries = await Task.countDocuments({ createdAt: { $gte: from, $lt: to } });
    const accepted = await Task.countDocuments({ createdAt: { $gte: from, $lt: to }, status: { $in: ['planned', 'progress', 'completed'] } });
    const revenue = rev?.total || 0;
    const costs = cost?.total || 0;
    return { revenue, costs, count: rev?.count || 0, avg: rev?.count ? revenue / rev.count : 0, inquiries, accepted, conversion: inquiries ? Math.round((accepted / inquiries) * 1000) / 10 : 0, margin: revenue ? Math.round(((revenue - costs) / revenue) * 1000) / 10 : null };
}

router.get('/v27/analityka', requireAdmin, asyncRoute(async (req, res) => {
    const range = String(req.query.zakres || 'miesiac');
    const now = new Date();
    const p = periodOf(range, now);
    const keys = AN.lastMonths(15, now);
    const since = new Date(Date.UTC(Number(keys[0].slice(0, 4)), Number(keys[0].slice(5)) - 1, 1) - 2 * 3_600_000);
    const inPeriod = { createdAt: { $gte: p.from, $lt: p.to } };

    const [cur, prev, revMonthly, costMonthly, sources, divisions, crew, funnelRow, heat, qt] = await Promise.all([
        periodStats(p.from, p.to),
        periodStats(p.prevFrom, p.prevTo),
        Task.aggregate([
            { $match: { status: 'completed', completedAt: { $gte: since } } },
            { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$completedAt', timezone: tz } }, total: { $sum: priceExpr }, count: { $sum: 1 } } }
        ]),
        Expense.aggregate([
            { $match: { date: { $gte: since } } },
            { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$date', timezone: tz } }, total: { $sum: '$price' } } }
        ]),
        Task.aggregate([
            { $match: inPeriod },
            { $group: { _id: { $ifNull: ['$source', 'Ręcznie'] }, inquiries: { $sum: 1 }, won: { $sum: { $cond: [{ $in: ['$status', ['planned', 'progress', 'completed']] }, 1, 0] } }, revenue: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, priceExpr, 0] } } } },
            { $sort: { inquiries: -1 } }, { $limit: 10 }
        ]),
        Task.aggregate([
            { $match: { status: 'completed', completedAt: { $gte: p.from, $lt: p.to } } },
            { $group: { _id: { $ifNull: ['$division', ''] }, revenue: { $sum: priceExpr }, count: { $sum: 1 } } },
            { $sort: { revenue: -1 } }
        ]),
        Task.aggregate([
            { $match: { status: 'completed', completedAt: { $gte: p.from, $lt: p.to } } },
            { $unwind: '$workers' },
            { $group: { _id: { $ifNull: ['$workers.employee', '$workers.name'] }, name: { $first: '$workers.name' }, count: { $sum: 1 }, revenue: { $sum: priceExpr }, reviews: { $sum: { $cond: [{ $in: ['$reviewRequest.status', ['sent', 'manual']] }, 1, 0] } } } },
            { $sort: { count: -1 } }, { $limit: 8 }
        ]),
        Task.aggregate([
            { $match: inPeriod },
            { $group: {
                _id: null,
                inquiries: { $sum: 1 },
                quoted: { $sum: { $cond: [{ $or: [{ $ne: [{ $ifNull: ['$quoteSentAt', null] }, null] }, { $in: ['$status', ['quoted', 'planned', 'progress', 'completed']] }] }, 1, 0] } },
                accepted: { $sum: { $cond: [{ $in: ['$status', ['planned', 'progress', 'completed']] }, 1, 0] } },
                completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
                reviews: { $sum: { $cond: [{ $in: ['$reviewRequest.status', ['sent', 'manual']] }, 1, 0] } },
                cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } }
            } }
        ]),
        Task.aggregate([
            { $match: { createdAt: { $gte: new Date(now.getTime() - 90 * 86_400_000) }, quoteRequestId: { $exists: true, $ne: null } } },
            { $group: { _id: { d: { $dayOfWeek: { date: '$createdAt', timezone: tz } }, h: { $hour: { date: '$createdAt', timezone: tz } } }, n: { $sum: 1 } } }
        ]),
        Task.find({ quoteSentAt: { $gte: p.from, $lt: p.to } }).select('createdAt quoteSentAt').lean()
    ]);

    const series = AN.monthlySeries(keys, revMonthly, costMonthly);
    const f = funnelRow[0] || {};
    res.json({
        success: true,
        range,
        period: { from: p.from, to: p.to },
        kpi: {
            revenue: cur.revenue, revenueChange: AN.change(cur.revenue, prev.revenue),
            count: cur.count, countChange: AN.change(cur.count, prev.count), avg: Math.round(cur.avg),
            conversion: cur.conversion, conversionPrev: prev.conversion,
            margin: cur.margin, marginPrev: prev.margin, costs: cur.costs
        },
        quoteTime: AN.quoteTimes(qt.map(t => ({ created: t.createdAt, sent: t.quoteSentAt }))),
        monthly: series.slice(-12),
        forecast: AN.forecast(series, 3),
        funnel: AN.funnel([
            { key: 'inquiries', label: 'Zapytania', value: f.inquiries || 0 },
            { key: 'quoted', label: 'Wyceny wysłane', value: f.quoted || 0 },
            { key: 'accepted', label: 'Zaakceptowane', value: f.accepted || 0 },
            { key: 'completed', label: 'Zrealizowane', value: f.completed || 0 },
            { key: 'reviews', label: 'Prośby o opinię', value: f.reviews || 0 }
        ]),
        cancelled: f.cancelled || 0,
        sources: sources.map(s => ({ source: s._id || 'Ręcznie', inquiries: s.inquiries, won: s.won, revenue: Math.round(s.revenue), conversion: s.inquiries ? Math.round((s.won / s.inquiries) * 1000) / 10 : 0 })),
        divisions: divisions.map(d => ({ division: d._id, revenue: Math.round(d.revenue), count: d.count })),
        crew: crew.map(c => ({ name: c.name || '—', count: c.count, revenue: Math.round(c.revenue), reviews: c.reviews })),
        heat: AN.heatGrid(heat)
    });
}));

module.exports = router;
module.exports.periodOf = periodOf;
