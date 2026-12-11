'use strict';
/**
 * Eksport fraz SEO → docs/frazy-seo.csv (fraza;adres strony).
 * Frazy biorą się z danych w scripts/site-v13/ (services/things/places/cities.json) — po ich zmianie: npm run frazy.
 */
const fs = require('fs');
const path = require('path');
const seo = require('../lib/seo');

const rows = seo.keywordRows();
const out = ['fraza;strona', ...rows.map(([k, url]) => `${k.replace(/;/g, ',')};${url}`)].join('\n') + '\n';
const file = path.join(__dirname, '..', 'docs', 'frazy-seo.csv');
fs.writeFileSync(file, out);
console.log(`Zapisano ${rows.length} fraz → ${path.relative(process.cwd(), file)} (stron: ${seo.allFiles().length})`);
