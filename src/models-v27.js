'use strict';

/**
 * RevSerwis 2027 — treści strony edytowane w RevMi (pasek ogłoszeń, cennik „Ile to kosztuje?”).
 * Jeden dokument `key: 'main'`; poprzednie wersje w `history` (ostatnie 20) — „Historia” w RevMi.
 */
const mongoose = require('mongoose');

const { Schema } = mongoose;
const model = (name, schema) => mongoose.models[name] || mongoose.model(name, schema);

const SiteContentSchema = new Schema(
    {
        key: { type: String, required: true, unique: true, default: 'main' },
        data: { type: Schema.Types.Mixed, default: null },
        updatedBy: { type: String, trim: true, maxlength: 140, default: '' },
        history: {
            type: [{ at: { type: Date, default: Date.now }, by: { type: String, default: '' }, data: Schema.Types.Mixed }],
            default: []
        }
    },
    { timestamps: true, minimize: false }
);

const SiteContent = model('SiteContent', SiteContentSchema);

module.exports = { SiteContent };
