/* Pomiar zapytań (Google Analytics 4 + Google Ads) i zgoda na cookies.
   - Tag Google ładuje się dopiero po zgodzie (tak obiecuje polityka prywatności).
   - window.gtag istnieje tylko po zgodzie; formularze wysyłają „generate_lead” po przyjęciu zgłoszenia.
   - Poza revserwis.pl (localhost, wersje testowe) tag się nie ładuje, żeby testy nie psuły statystyk. */
(function () {
  'use strict';
  var ID = 'G-VTLZW64VGN', KEY = 'rev-zgoda-pomiar';
  var live = /(^|\.)revserwis\.pl$/.test(location.hostname);
  var priv = /^\/konto/.test(location.pathname); // panel klienta: bez pomiaru
  var box = null, started = false;

  function read() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function save(v) { try { localStorage.setItem(KEY, v); } catch (e) { /* tryb prywatny */ } }

  function start() {
    if (started || priv) return;
    started = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', { ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted', analytics_storage: 'granted' });
    window.gtag('js', new Date());
    window.gtag('config', ID);
    if (!live) return;
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + ID;
    document.head.appendChild(s);
  }

  function clearCookies() {
    document.cookie.split(';').forEach(function (c) {
      var n = c.split('=')[0].trim();
      if (!/^(_ga|_gcl|_gid)/.test(n)) return;
      ['', '; domain=.revserwis.pl', '; domain=' + location.hostname].forEach(function (d) {
        document.cookie = n + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + d;
      });
    });
  }

  function choose(v) {
    save(v);
    if (box) { box.remove(); box = null; }
    if (v === 'tak') { start(); return; }
    clearCookies();
    if (started) location.reload(); // cofnięta zgoda: strona bez tagu
  }

  function ask() {
    if (box) return;
    var st = document.createElement('style');
    st.textContent = '.zgoda{position:fixed;left:16px;right:16px;bottom:16px;z-index:90;max-width:560px;margin:0 auto;padding:18px;border-radius:16px;background:#17181b;border:1px solid rgba(255,255,255,.14);color:#f3f4f6;font-size:14px;line-height:1.5;box-shadow:0 12px 40px rgba(0,0,0,.5)}' +
      '.zgoda p{margin:0 0 14px}.zgoda a{text-decoration:underline}.zgoda div{display:grid;grid-template-columns:1fr 1fr;gap:10px}' +
      '.zgoda button{min-height:46px;border-radius:12px;border:1px solid rgba(255,255,255,.3);background:#26282d;color:#f3f4f6;font:inherit;font-weight:700;cursor:pointer}.zgoda button:hover{border-color:#03f0ba}' +
      '@media(max-width:900px){.zgoda{bottom:calc(84px + env(safe-area-inset-bottom))}}';
    document.head.appendChild(st);
    box = document.createElement('section');
    box.className = 'zgoda';
    box.setAttribute('aria-label', 'Zgoda na cookies');
    box.innerHTML = '<p>Za Twoją zgodą użyjemy cookies Google, żeby mierzyć odwiedziny i skuteczność reklam. Strona i wycena działają także bez zgody. <a href="/polityka-prywatnosci.html">Polityka prywatności</a></p><div><button type="button" data-z="nie">Odrzucam</button><button type="button" data-z="tak">Zgadzam się</button></div>';
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-z]');
      if (b) choose(b.getAttribute('data-z'));
    });
    document.body.appendChild(box);
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target : null;
    if (!t) return;
    if (t.closest('[data-cookie-settings]')) { ask(); return; }
    var a = t.closest('a[href]');
    if (!a || !window.gtag) return;
    var h = a.getAttribute('href');
    if (/^tel:/.test(h)) window.gtag('event', 'klik_telefon', { page: location.pathname });
    else if (/^https:\/\/wa\.me\//.test(h)) window.gtag('event', 'klik_whatsapp', { page: location.pathname });
    else if (/^https:\/\/www\.pusty-lokal\.pl/.test(h)) window.gtag('event', 'klik_pustylokal', { page: location.pathname });
  });

  var z = read();
  if (z === 'tak') start();
  else if (z !== 'nie' && !priv) ask();
})();
