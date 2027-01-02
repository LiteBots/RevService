'use strict';
/**
 * Oferta dla firm (PDF) → Public/oferta-revserwis-dla-firm.pdf
 * Treści: scripts/site-v13/b2b-uslugi.json i b2b-branze.json. Po ich zmianie: npm run oferta (potrzebny Google Chrome;
 * inna ścieżka: CHROME=/sciezka/do/chrome npm run oferta). Gotowy plik jest w repozytorium, serwer niczego nie generuje.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const read = f => JSON.parse(fs.readFileSync(path.join(__dirname, 'site-v13', f), 'utf8'));
const services = read('b2b-uslugi.json').services;
const industries = read('b2b-branze.json').industries;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const low = x => /^[A-ZĄĆĘŁŃÓŚŹŻ]{2}/.test(x) ? x : x.charAt(0).toLowerCase() + x.slice(1);
const b64 = f => fs.readFileSync(path.join(root, f)).toString('base64');

const foot = '<footer><span>RevSerwis · Rev Serwis Kacper Taczała · NIP 8393269274</span><span>735 396 534 · kontakt@revserwis.pl · revserwis.pl</span></footer>';
const html = `<!DOCTYPE html><html lang="pl"><head><meta charset="utf-8"><title>Oferta RevSerwis dla firm</title><style>
@font-face{font-family:N;src:url(data:font/ttf;base64,${b64('assets-src/fonts/NotoSans-Regular.ttf')});font-weight:400}
@font-face{font-family:N;src:url(data:font/ttf;base64,${b64('assets-src/fonts/NotoSans-Bold.ttf')});font-weight:700}
@page{size:A4;margin:0}*{box-sizing:border-box;margin:0;padding:0}
body{font:400 10pt/1.45 N;color:#1b1f1e;-webkit-print-color-adjust:exact;print-color-adjust:exact}
section{width:210mm;height:297mm;padding:18mm 17mm 24mm;position:relative;page-break-after:always;overflow:hidden}
section:last-child{page-break-after:auto}
h1{font-size:33pt;line-height:1.1;letter-spacing:-.02em}h2{font-size:21pt;line-height:1.15;margin-bottom:7mm}h3{font-size:11.5pt;line-height:1.3;margin-bottom:1mm}
.cover{background:#03241b;color:#fff;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:3mm;font-weight:700;font-size:15pt}.brand img{width:10mm}
.cover h1{margin-top:52mm;max-width:150mm}.cover p{font-size:13pt;margin-top:7mm;max-width:145mm;color:#cfe5de}
.cover .ct{margin-top:auto;border-top:.3mm solid #2f5a4d;padding-top:7mm;font-size:12pt}.cover .ct b{font-size:19pt;color:#03f0ba;display:block}
.g{display:grid;grid-template-columns:1fr 1fr;gap:6mm 9mm}.g p{color:#48514e}.g>div{border-top:.5mm solid #00a37d;padding-top:2.5mm}
.b{display:grid;grid-template-columns:1fr 1fr;gap:4.3mm 9mm}.b p{color:#48514e;font-size:9.3pt}.b h3{font-size:10.5pt;margin:0}
ol{padding-left:5mm;display:flex;flex-direction:column;gap:2.5mm}.sp{margin-top:11mm}
footer{position:absolute;left:17mm;right:17mm;bottom:10mm;display:flex;justify-content:space-between;font-size:8pt;color:#66706c;border-top:.2mm solid #cfd6d3;padding-top:2.5mm}
</style></head><body>
<section class="cover"><div class="brand"><img src="data:image/png;base64,${b64('Public/assets/brand/revserwis-mark-white.png')}" alt="">RevSerwis</div>
<h1>Oferta dla firm i instytucji</h1><p>Rozładunki, przeładunki, wniesienie, montaż, przeprowadzki i wywóz. Jedna ekipa, jeden opiekun i jedna faktura.</p>
<div class="ct"><b>735 396 534</b>kontakt@revserwis.pl · revserwis.pl/dla-firm.html<br>Baza w Słupsku. Pomorskie i zachodniopomorskie własną ekipą, reszta Polski z partnerami.</div></section>
<section><h2>Co robimy dla firm</h2><div class="g">${services.map(s => `<div><h3>${esc(s.name)}</h3><p>${esc(s.short)} ${esc('Między innymi: ' + s.items.slice(0, 3).map(low).join(', '))}.</p></div>`).join('')}</div>
<h3 class="sp">Zlecisz nam też</h3><p>Przeprowadzki biur i urzędów, transport z wniesieniem, rozbiórki i skuwanie, przewóz pracowników i gości busem do 8 osób.</p>${foot}</section>
<section><h2>Dla kogo pracujemy</h2><div class="b">${industries.map(i => `<div><h3>${esc(i.name)}</h3><p>${esc(i.short)}</p></div>`).join('')}</div>${foot}</section>
<section><h2>Jak współpracujemy</h2><div class="g">
<div><h3>Jedno zlecenie</h3><p>Wycena całego zlecenia, termin i faktura VAT po wykonaniu. Bez umowy na przyszłość.</p></div>
<div><h3>Stałe terminy</h3><p>Ustalony dzień, zakres i stawka, a na koniec miesiąca jedna faktura.</p></div>
<div><h3>Umowa ramowa</h3><p>Cennik, czas reakcji i zasady rozliczeń na piśmie. Zlecasz telefonem lub mailem.</p></div>
<div><h3>Raport ze zdjęciami</h3><p>Po pracy wysyłamy zdjęcia, które możesz przekazać dalej.</p></div></div>
<h2 class="sp">Co podać w zapytaniu</h2><ol><li>Miejsce i termin, najlepiej z godziną dostawy lub oknem na prace.</li><li>Co przenosimy: rodzaj, liczba sztuk lub palet, waga najcięższej rzeczy.</li><li>Warunki na miejscu: rampa, wózek, winda, piętra, odległość noszenia.</li><li>Zakres: rozładunek, wniesienie, montaż, wywóz, sprzątanie.</li><li>Czy to jednorazowe zlecenie, czy stała współpraca.</li></ol>
<p class="sp"><b>Zadzwoń: 735 396 534</b><br>Napisz: kontakt@revserwis.pl<br>Formularz: revserwis.pl/dla-firm.html</p>
<p class="sp" style="font-size:8.5pt;color:#66706c">Dokument ma charakter informacyjny i nie stanowi oferty w rozumieniu Kodeksu cywilnego. Cenę i zakres potwierdzamy w indywidualnej wycenie.</p>${foot}</section>
</body></html>`;

const chrome = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && fs.existsSync(p));
if (!chrome) { console.error('Nie znaleziono Google Chrome. Ustaw zmienną CHROME.'); process.exit(1); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oferta-'));
const out = path.join(root, 'Public', 'oferta-revserwis-dla-firm.pdf');
fs.writeFileSync(path.join(tmp, 'o.html'), html);
const before = fs.existsSync(out) ? fs.statSync(out).mtimeMs : 0;
spawnSync(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${path.join(tmp, 'profil')}`, '--no-pdf-header-footer', `--print-to-pdf=${out}`, 'file://' + path.join(tmp, 'o.html')], { stdio: 'ignore', timeout: 60000 });
const ok = fs.existsSync(out) && fs.statSync(out).mtimeMs > before;
fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
if (!ok) { console.error('Chrome nie zapisał pliku PDF.'); process.exit(1); }
console.log('Zapisano', path.relative(root, out), Math.round(fs.statSync(out).size / 1024) + ' kB');
