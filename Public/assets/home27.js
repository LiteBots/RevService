/* RevSerwis 2027 — strona główna: wybór usługi w hero (ładunek w busie), karuzela opinii, menu na telefonie,
   pasek ogłoszeń i cennik z RevMi (/api/strona/tresci), realizacje (/api/realizacje), kursy „Po drodze” (/api/powrot). */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var money = function (n) { return new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 2 }).format(n); };
  var getJSON = function (url) { return fetch(url, { headers: { Accept: 'application/json' } }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); };
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Menu na telefonie */
  var mb = $('.menu-btn'), mn = $('#mnav');
  if (mb && mn) {
    mb.addEventListener('click', function () {
      var open = !mn.classList.contains('open');
      mn.classList.toggle('open', open);
      mb.setAttribute('aria-expanded', open ? 'true' : 'false');
      mb.innerHTML = open ? '<i class="fa-solid fa-xmark"></i>' : '<i class="fa-solid fa-bars"></i>';
      document.body.style.overflow = open ? 'hidden' : '';
    });
    $$('a', mn).forEach(function (a) { a.addEventListener('click', function () { mn.classList.remove('open'); document.body.style.overflow = ''; }); });
  }

  /* Hero: wybór usługi zmienia przycisk i ładunek w busie */
  var pick = $('#pick'), cta = $('#cta'), cargo = $('#cargoIcons');
  if (pick && cta) {
    pick.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      $$('button', pick).forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      cta.innerHTML = 'Wyceń ' + esc(b.getAttribute('data-s')) + ' <i class="fa-solid fa-arrow-right"></i>';
      cta.setAttribute('href', '/wycena.html?usluga=' + encodeURIComponent(b.getAttribute('data-u')));
      if (!cargo) return;
      var c = b.getAttribute('data-c').split('|');
      cargo.style.opacity = 0;
      setTimeout(function () { ['cg1', 'cg2', 'cg3'].forEach(function (id, i) { var t = document.getElementById(id); if (t) t.textContent = c[i]; }); cargo.style.opacity = 1; }, 250);
    });
  }

  /* Karuzela opinii (dane z reviews.json wstawione przy budowaniu strony) */
  var rvData = $('#rvData'), body = $('#rvBody');
  if (rvData && body) {
    var R = []; try { R = JSON.parse(rvData.textContent); } catch (e) { R = []; }
    var dots = $$('#rvDots i'), ri = 0;
    var show = function (i) {
      body.classList.add('out');
      setTimeout(function () {
        var r = R[i];
        $('#rvText').textContent = r.text; $('#rvName').textContent = r.author; $('#rvMeta').textContent = r.meta; $('#rvAv').textContent = r.author.charAt(0).toUpperCase();
        body.classList.remove('out');
      }, 350);
      dots.forEach(function (d, k) { d.className = k < i ? 'done' : (k === i ? 'on' : ''); });
    };
    if (R.length > 1 && !reduced) setInterval(function () { if (!document.hidden) { ri = (ri + 1) % R.length; show(ri); } }, 6000);
  }

  /* Pasek ogłoszeń i cennik z RevMi */
  var top = $('#topbar'), prices = $('#cennik');
  getJSON('/api/strona/tresci').then(function (d) {
    if (top && d.topbar) {
      top.innerHTML = '<i class="fa-solid fa-bolt" aria-hidden="true"></i>&nbsp; ' + esc(d.topbar.text) + (d.topbar.linkText && d.topbar.linkUrl ? ' · <a href="' + esc(d.topbar.linkUrl) + '">' + esc(d.topbar.linkText) + '</a>' : '');
      top.hidden = false;
    }
    if (prices && d.pricing) {
      $('[data-pr-title]', prices).textContent = d.pricing.title;
      $('[data-pr-lead]', prices).textContent = d.pricing.lead;
      $('[data-pr-items]', prices).innerHTML = d.pricing.items.map(function (it) {
        var unit = it.unit && it.unit !== 'zł' ? it.unit.replace(/^zł/, '') : '';
        return '<div class="pc' + (it.highlight ? ' hl' : '') + '">' + (it.highlight ? '<span class="pop">Najczęściej</span>' : '') +
          '<i class="fa-solid ' + esc(it.icon) + '" aria-hidden="true"></i><span>' + esc(it.name) + '</span><b>od ' + money(it.price) + ' zł' + (unit ? '<span class="unit">' + esc(unit) + '</span>' : '') + '</b>' +
          (it.note ? '<small>' + esc(it.note) + '</small>' : '') + '</div>';
      }).join('');
      prices.hidden = false;
    }
  }).catch(function () { /* bez paska i cennika — strona działa dalej */ });

  /* Realizacje (dodawane w RevMi) */
  var cases = $('[data-cases]');
  if (cases) {
    getJSON('/api/realizacje').then(function (d) {
      var list = (d.realizations || []).filter(function (r) { return r.before.length || r.after.length; }).slice(0, 3);
      if (!list.length) return;
      var img = function (r, id, label) { return '<div><img loading="lazy" src="/api/realizacje/' + esc(r.id) + '/zdjecie/' + esc(id) + '" alt="' + esc(label + ': ' + r.title) + '"><em>' + label.toUpperCase() + '</em></div>'; };
      cases.innerHTML = list.map(function (r, i) {
        var b = r.before[0], a = r.after[0];
        var meta = [r.when, r.crew].filter(Boolean).join(' · ');
        return '<article class="cs' + (i === 0 ? ' big' : '') + '"><div class="cs-img' + (i ? ' sm' : '') + '"' + (b && a ? '' : ' style="grid-template-columns:1fr"') + '>' + (b ? img(r, b, 'Przed') : '') + (a ? img(r, a, 'Po') : '') + '</div>' +
          '<div class="cs-c">' + (r.service ? '<span class="chip">' + esc(r.service) + '</span>' : '') + '<b>' + esc(r.title) + '</b>' + (meta ? '<small>' + esc(meta) + '</small>' : '') + (i === 0 && r.summary ? '<p>' + esc(r.summary) + '</p>' : '') + '</div></article>';
      }).join('');
      if (list.length === 1) cases.style.gridTemplateColumns = '1fr';
      cases.closest('section').hidden = false;
    }).catch(function () { /* sekcja zostaje ukryta */ });
  }

  /* Po drodze — kursy z RevMi */
  var trips = $('[data-trips27]');
  if (trips) {
    var DAYS = new Intl.DateTimeFormat('pl-PL', { weekday: 'short', day: 'numeric', month: 'long' });
    var tripPrice = function (t) { return Math.max(Number(t.minPrice) || 0, Math.round(Number(t.pricePerM3) || 0)); };
    getJSON('/api/powrot').then(function (d) {
      var list = (d.trips || []).slice(0, 3);
      if (!list.length) {
        trips.innerHTML = '<div class="trip-empty"><b style="color:var(--text)">Teraz nie mamy wolnych tras.</b><br>Nowe kursy pojawiają się co tydzień. <a href="/wycena.html?usluga=transport">Zapytaj o swoją trasę</a>.</div>';
        return;
      }
      trips.innerHTML = list.map(function (t, i) {
        var used = t.capacityM3 ? Math.round(100 - (t.remainingM3 / t.capacityM3) * 100) : 0;
        var full = t.status === 'full' || t.remainingM3 <= 0.24;
        var from = t.minPrice || t.pricePerM3 ? tripPrice(t) : 0;
        return '<a class="trip' + (i === 0 && !full ? ' hot' : '') + '" href="/po-drodze.html"><div><div class="r">' + esc(t.from) + ' <i class="fa-solid fa-arrow-right"></i> ' + esc(t.to) + '</div>' +
          '<div class="meta"><i class="fa-regular fa-calendar"></i> ' + esc(DAYS.format(new Date(t.date))) + (t.via ? ' · przez ' + esc(t.via) : '') + '</div></div>' +
          '<div class="cap"><div class="bar"><i style="width:' + Math.min(100, Math.max(4, used)) + '%"></i></div><small>' + (full ? 'Brak miejsca' : 'Wolne ' + String(t.remainingM3).replace('.', ',') + ' z ' + t.capacityM3 + ' m³') + '</small></div>' +
          '<div class="price">' + (t.discountPct ? '<small>' + t.discountPct + '% taniej</small>' : '<small>za 1 m³</small>') + (from ? 'od ' + money(from) + ' zł' : 'wycena') + '</div></a>';
      }).join('');
    }).catch(function () { trips.innerHTML = '<div class="trip-empty">Nie udało się wczytać tras. Zadzwoń: 735 396 534.</div>'; });
  }

  /* Reklama PustyLokal: suwak przed/po */
  var suwak = $('[data-pl-suwak]');
  if (suwak) suwak.addEventListener('input', function () { suwak.parentNode.style.setProperty('--x', suwak.value + '%'); });
})();
