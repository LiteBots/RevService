/* RevMi 2027 — „Strona i cennik” (pasek ogłoszeń + cennik na stronie głównej, z podglądem i historią),
   „Wyniki” (analityka: przychód 12 mies. + prognoza, lejek, źródła, działy, ekipy, godziny zapytań)
   oraz czytelniejsze karty zleceń dla ekip (postęp checklisty, „teraz w realizacji”, uwaga od biura). */
'use strict';

(function () {
  const RM = window.RM;
  const { esc, $, $$ } = RM;
  const views = RM.views;

  if (!document.getElementById('v27css')) {
    const st = document.createElement('style');
    st.id = 'v27css';
    st.textContent = `
      .nav a .new27{margin-left:auto;font-size:9.5px;font-weight:800;letter-spacing:.06em;padding:2px 6px;border-radius:6px;background:rgba(52,240,196,.16);color:var(--accent)}
      .s27{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:16px;align-items:start}
      @media(max-width:1100px){.s27{grid-template-columns:1fr}}
      .s27 .card{padding:18px}
      .s27-head{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px}
      .s27-head h2{font-size:16px;margin:0}.s27-head p{margin:2px 0 0;color:var(--muted);font-size:12.5px}
      .s27-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
      .s27-grid .full{grid-column:1/-1}
      @media(max-width:640px){.s27-grid{grid-template-columns:1fr}}
      .s27 label.f{display:grid;gap:5px;font-size:12px;color:var(--muted);font-weight:700}
      .s27 label.f input,.s27 label.f select,.s27 label.f textarea{width:100%;min-width:0}
      .pr27{display:grid;gap:8px;margin-top:8px}
      .pr27-row{display:grid;min-width:0;grid-template-columns:auto 140px minmax(0,1fr) 96px 92px;grid-template-areas:"sw ic name price unit" ". note note note act";gap:8px;align-items:center;padding:8px;border:1px solid var(--line);border-radius:12px;background:var(--surface)}
      .pr27-row.field input:not([type=checkbox]),.pr27-row.field select{min-height:38px;padding:7px 10px;font-size:13.5px}
      .pr27-row.off{opacity:.55}
      .pr27-row.hl{border-color:rgba(52,240,196,.45)}
      .pr27-row>.switch{grid-area:sw}.pr27-row .ic{grid-area:ic}.pr27-row [data-f="name"]{grid-area:name}.pr27-row [data-f="price"]{grid-area:price}.pr27-row .unit{grid-area:unit}.pr27-row .note{grid-area:note}.pr27-row .act{grid-area:act;display:flex;gap:4px;justify-content:flex-end;align-items:center}
      .pr27-row .mv{display:flex;gap:2px}
      .pr27-row .mv button,.pr27-row .x{border:0;background:none;color:var(--muted);cursor:pointer;padding:2px 4px;font-size:12px}
      .pr27-row .x:hover{color:#f87171}
      .pr27-row .star{border:1px solid var(--line);background:none;color:var(--muted);border-radius:8px;width:32px;height:32px;cursor:pointer}
      .pr27-row .star.on{color:var(--accent);border-color:var(--accent)}
      @media(max-width:700px){.pr27-row{grid-template-columns:auto minmax(0,1fr) 90px;grid-template-areas:"sw name name" "ic price unit" "note note note" "act act act"}}
      .pv27{border-radius:16px;overflow:hidden;border:1px solid var(--line);background:#030303;font-family:"Plus Jakarta Sans",var(--font,sans-serif)}
      .pv27 .bar{background:#03f0ba;color:#03241b;font-size:12px;font-weight:700;text-align:center;padding:7px 10px}
      .pv27 .bar u{text-underline-offset:2px}
      .pv27 .in{padding:18px}
      .pv27 h3{font-size:20px;margin:0 0 4px;color:#f3f4f6}.pv27 .lead{color:#9ca3af;font-size:12.5px;margin:0 0 12px}
      .pv27 .g{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px}
      .pv27 .pc{position:relative;background:#0b0c0e;border:1px solid #1d1f23;border-radius:14px;padding:12px;display:grid;gap:4px;color:#e5e7eb;font-size:12.5px}
      .pv27 .pc.hl{border-color:#03f0ba;background:linear-gradient(180deg,rgba(3,240,186,.09),#0b0c0e)}
      .pv27 .pc i{color:#03f0ba}.pv27 .pc b{font-size:17px;color:#fff}.pv27 .pc small{color:#9ca3af}
      .pv27 .pop{position:absolute;right:8px;top:8px;background:#03f0ba;color:#03241b;font-size:9.5px;font-weight:800;padding:2px 6px;border-radius:6px}
      .pv27 .empty{color:#6b7280;font-size:12.5px;padding:18px;text-align:center}
      .hist27{display:grid;gap:6px;max-height:260px;overflow:auto}
      .hist27 div{display:flex;justify-content:space-between;gap:10px;align-items:center;font-size:12.5px;padding:7px 0;border-bottom:1px solid var(--line)}
      .save27{position:sticky;bottom:10px;z-index:5;display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:14px;padding:12px 14px;border-radius:14px;border:1px solid rgba(52,240,196,.35);background:color-mix(in srgb,var(--surface) 88%,transparent);backdrop-filter:blur(12px)}
      .save27 small{color:var(--muted)}
      .an27 .kpis{grid-template-columns:repeat(5,minmax(0,1fr))}
      @media(max-width:1100px){.an27 .kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
      .an27 .chg{font-weight:800;font-size:12px}.an27 .chg.up{color:#34d399}.an27 .chg.down{color:#f87171}
      .an27 .row2{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:16px;margin-bottom:16px}
      .an27 .row3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;margin-bottom:16px}
      @media(max-width:1100px){.an27 .row2,.an27 .row3{grid-template-columns:1fr}}
      .an27 .card{padding:18px}
      .an27 h3{font-size:15px;margin:0 0 12px;display:flex;justify-content:space-between;align-items:center;gap:8px}
      .an27 h3 small{color:var(--muted);font-weight:600;font-size:12px}
      .ch27{display:grid;grid-template-columns:repeat(15,minmax(0,1fr));gap:6px;align-items:end;height:190px}
      .ch27 .c{display:grid;grid-template-rows:1fr auto;height:100%;gap:6px;text-align:center;min-width:0}
      .ch27 .st{display:flex;flex-direction:column;justify-content:flex-end;gap:2px;height:100%}
      .ch27 .st i{display:block;border-radius:6px 6px 2px 2px;background:var(--accent);min-height:2px}
      .ch27 .st i.cost{background:rgba(248,113,113,.55);border-radius:2px}
      .ch27 .c.fc .st i{background:repeating-linear-gradient(135deg,rgba(52,240,196,.55) 0 5px,rgba(52,240,196,.2) 5px 10px)}
      .ch27 small{color:var(--muted);font-size:10.5px;font-weight:700;text-transform:uppercase}
      .lg27{display:flex;gap:14px;font-size:12px;color:var(--muted);margin-top:10px;flex-wrap:wrap}
      .lg27 span::before{content:"";display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px;background:var(--c)}
      .fn27{display:grid;gap:8px}
      .fn27 div{display:grid;grid-template-columns:130px 1fr 70px;gap:10px;align-items:center;font-size:12.5px}
      .fn27 span.b{height:26px;border-radius:8px;background:var(--surface-3);overflow:hidden}
      .fn27 span.b i{display:flex;align-items:center;height:100%;padding-left:8px;font-style:normal;font-weight:800;color:#03241b;background:var(--accent);border-radius:8px;white-space:nowrap;min-width:28px}
      .fn27 strong{text-align:right}
      .tb27{width:100%;border-collapse:collapse;font-size:12.5px}
      .tb27 th{text-align:left;color:var(--muted);font-weight:700;font-size:11.5px;padding:0 6px 8px}
      .tb27 td{padding:8px 6px;border-top:1px solid var(--line)}
      .tb27 td.n{text-align:right;font-weight:800;white-space:nowrap}
      .hm27{display:grid;grid-template-columns:28px repeat(24,minmax(0,1fr));gap:2px;font-size:10px;color:var(--muted)}
      .hm27 i{height:16px;border-radius:3px;background:var(--accent)}
      .hm27 em{font-style:normal;text-align:center}
      /* Karty zleceń — czytelniej dla ekip */
      .task.now27{border-color:rgba(52,240,196,.55)!important;box-shadow:0 0 0 1px rgba(52,240,196,.25),0 10px 30px -18px rgba(52,240,196,.6)}
      .task .prog27{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:12px;font-weight:700;color:var(--muted)}
      .task .prog27 span.b{flex:1;max-width:180px;height:6px;border-radius:6px;background:var(--surface-3);overflow:hidden}
      .task .prog27 span.b i{display:block;height:100%;background:var(--accent);border-radius:6px}
      .task .note27{display:flex;gap:8px;align-items:flex-start;margin-top:8px;padding:7px 10px;border-radius:10px;background:rgba(251,191,36,.1);border:1px solid rgba(251,191,36,.3);color:#fcd34d;font-size:12.5px;font-weight:600;text-align:left}
      .task .note27 b{color:#fbbf24;white-space:nowrap}
      .task .now-tag27{display:inline-flex;align-items:center;gap:5px;font-size:10.5px;font-weight:800;letter-spacing:.05em;color:var(--accent);margin-right:6px}
      .task .now-tag27::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 3px rgba(52,240,196,.25);animation:pulse27 1.6s infinite}
      @keyframes pulse27{50%{box-shadow:0 0 0 6px rgba(52,240,196,0)}}
      @media (prefers-reduced-motion:reduce){.task .now-tag27::before{animation:none}}
    `;
    document.head.appendChild(st);
  }

  const money = n => new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 0 }).format(Math.round(Number(n) || 0)) + ' zł';
  const kzl = n => (Math.abs(n) >= 10000 ? (Math.round(n / 100) / 10).toLocaleString('pl-PL') + ' tys.' : money(n));
  const dt = v => (v ? new Date(v).toLocaleString('pl-PL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
  const ICON_LABEL = { 'fa-truck-ramp-box': 'Przeprowadzka', 'fa-house': 'Dom', 'fa-building': 'Biuro', 'fa-box-open': 'Opróżnianie', 'fa-recycle': 'Odpady', 'fa-dumpster': 'Kontener', 'fa-dolly': 'Transport', 'fa-couch': 'Meble', 'fa-hammer': 'Rozbiórki', 'fa-van-shuttle': 'Przewóz osób', 'fa-piano': 'Pianino', 'fa-tag': 'Inne' };

  /* ================================================================== */
  /* Strona i cennik                                                      */
  /* ================================================================== */
  let st27 = null; // { content, icons, units, history, dirty }

  const previewHtml = c => {
    const tb = c.topbar, pr = c.pricing;
    const items = (pr.items || []).filter(i => i.visible && Number(i.price) > 0);
    const unit = u => (u && u !== 'zł' ? `<span style="font-size:.65em;color:#9ca3af">${esc(u.replace(/^zł/, ''))}</span>` : '');
    return `<div class="pv27">
      ${tb.enabled && tb.text ? `<div class="bar"><i class="fa-solid fa-bolt"></i>&nbsp; ${esc(tb.text)}${tb.linkText ? ` · <u>${esc(tb.linkText)}</u>` : ''}</div>` : ''}
      <div class="in">${pr.enabled ? `<h3>${esc(pr.title || '')}</h3><p class="lead">${esc(pr.lead || '')}</p>
        <div class="g">${items.map(i => `<div class="pc ${i.highlight ? 'hl' : ''}">${i.highlight ? '<span class="pop">Najczęściej</span>' : ''}<i class="fa-solid ${esc(i.icon)}"></i><span>${esc(i.name)}</span><b>od ${esc(new Intl.NumberFormat('pl-PL').format(i.price))} zł${unit(i.unit)}</b>${i.note ? `<small>${esc(i.note)}</small>` : ''}</div>`).join('') || '<div class="empty">Brak widocznych pozycji z ceną.</div>'}</div>`
        : '<div class="empty"><i class="fa-solid fa-eye-slash"></i> Sekcja „Ile to kosztuje?” jest wyłączona — nie pokazuje się na stronie.</div>'}</div></div>`;
  };

  const itemRow = (it, i, icons, units) => `<div class="pr27-row field ${it.visible ? '' : 'off'} ${it.highlight ? 'hl' : ''}" data-i="${i}">
      <label class="switch" title="Widoczna na stronie"><input type="checkbox" data-f="visible" ${it.visible ? 'checked' : ''}><span></span></label>
      <select class="ic" data-f="icon" title="Ikona">${icons.map(ic => `<option value="${esc(ic)}" ${ic === it.icon ? 'selected' : ''} title="${esc(ICON_LABEL[ic] || ic)}">${esc(ICON_LABEL[ic] || ic)}</option>`).join('')}</select>
      <input data-f="name" value="${esc(it.name)}" placeholder="Nazwa, np. Przeprowadzka kawalerki" maxlength="80" aria-label="Nazwa">
      <input data-f="price" type="number" min="0" step="1" value="${it.price || ''}" placeholder="Cena od" aria-label="Cena od">
      <select class="unit" data-f="unit" aria-label="Jednostka">${units.map(u => `<option ${u === it.unit ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select>
      <input class="note" data-f="note" value="${esc(it.note || '')}" placeholder="Dopisek, np. 2 osoby + bus" maxlength="80" aria-label="Dopisek">
      <div class="act">
      <button type="button" class="star ${it.highlight ? 'on' : ''}" data-star title="Wyróżnij jako „Najczęściej”"><i class="fa-solid fa-star"></i></button>
      <div class="mv"><button type="button" data-up title="W górę"><i class="fa-solid fa-chevron-up"></i></button><button type="button" class="x" data-del title="Usuń"><i class="fa-solid fa-trash"></i></button><button type="button" data-down title="W dół"><i class="fa-solid fa-chevron-down"></i></button></div></div>
    </div>`;

  views.strona = {
    title: 'Strona i cennik',
    admin: true,
    async render(el) {
      el.innerHTML = '<div class="skeleton"></div>';
      const d = await RM.api('/api/v27/strona');
      st27 = { content: d.content, icons: d.icons, units: d.units, max: d.maxItems || 12, history: d.history || [], updatedAt: d.updatedAt, updatedBy: d.updatedBy, dirty: false };
      draw(el);
    }
  };

  function draw(el) {
    const c = st27.content, tb = c.topbar, pr = c.pricing;
    el.innerHTML = `<div class="page-head"><div><h1>Strona i cennik</h1><p>Pasek nad stroną główną i sekcja „Ile to kosztuje?”. Zmiany widać na revserwis.pl zaraz po zapisaniu.</p></div>
      <div class="btn-row"><a class="btn" href="/" target="_blank" rel="noopener"><i class="fa-solid fa-arrow-up-right-from-square"></i> Otwórz stronę</a></div></div>
      <div class="s27">
        <div style="display:grid;gap:16px">
          <div class="card">
            <div class="s27-head"><div><h2><i class="fa-solid fa-bullhorn" style="color:var(--accent)"></i> Pasek ogłoszeń</h2><p>Krótki komunikat nad menu: wolne terminy, promocja, święta.</p></div>
              <label class="switch"><input type="checkbox" data-tb="enabled" ${tb.enabled ? 'checked' : ''}><span></span></label></div>
            <div class="s27-grid">
              <label class="f field full">Treść<input data-tb="text" value="${esc(tb.text)}" maxlength="140" placeholder="np. Wolne terminy w tym tygodniu: Słupsk i okolice"></label>
              <label class="f field">Tekst linku<input data-tb="linkText" value="${esc(tb.linkText)}" maxlength="40" placeholder="np. Sprawdź i zarezerwuj"></label>
              <label class="f field">Link<select data-tb="linkUrl">${[['/wycena.html', 'Formularz wyceny'], ['/po-drodze.html', 'Po drodze (kursy)'], ['/dla-firm.html', 'Dla firm'], ['/kontakt.html', 'Kontakt'], ['#cennik', 'Cennik na stronie'], ['', 'Bez linku']].concat(['/wycena.html', '/po-drodze.html', '/dla-firm.html', '/kontakt.html', '#cennik', ''].includes(tb.linkUrl) ? [] : [[tb.linkUrl, tb.linkUrl]]).map(([v, l]) => `<option value="${esc(v)}" ${v === tb.linkUrl ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
              <label class="f field">Pokazuj od (opcjonalnie)<input type="date" data-tb="from" value="${esc(tb.from || '')}"></label>
              <label class="f field">Pokazuj do (opcjonalnie)<input type="date" data-tb="to" value="${esc(tb.to || '')}"></label>
            </div>
          </div>
          <div class="card">
            <div class="s27-head"><div><h2><i class="fa-solid fa-tags" style="color:var(--accent)"></i> Ile to kosztuje?</h2><p>Ceny „od”. Pozycja bez ceny nie może być widoczna. Gwiazdka = karta „Najczęściej”.</p></div>
              <label class="switch"><input type="checkbox" data-pr="enabled" ${pr.enabled ? 'checked' : ''}><span></span></label></div>
            <div class="s27-grid">
              <label class="f field">Tytuł<input data-pr="title" value="${esc(pr.title)}" maxlength="80"></label>
              <label class="f field">Opis pod tytułem<input data-pr="lead" value="${esc(pr.lead)}" maxlength="240"></label>
            </div>
            <div class="pr27">${pr.items.map((it, i) => itemRow(it, i, st27.icons, st27.units)).join('')}</div>
            <button type="button" class="btn sm" data-add style="margin-top:10px" ${pr.items.length >= st27.max ? 'disabled' : ''}><i class="fa-solid fa-plus"></i> Dodaj pozycję</button>
          </div>
        </div>
        <div style="display:grid;gap:16px;position:sticky;top:12px">
          <div class="card"><div class="s27-head"><div><h2>Podgląd</h2><p>Tak to zobaczą klienci.</p></div></div><div data-pv>${previewHtml(c)}</div></div>
          <div class="card"><div class="s27-head"><div><h2>Historia zmian</h2><p>${st27.updatedAt ? `Ostatnio: ${esc(dt(st27.updatedAt))}${st27.updatedBy ? ' · ' + esc(st27.updatedBy) : ''}` : 'Jeszcze nic nie zapisano — działają ustawienia domyślne (wszystko wyłączone).'}</p></div></div>
            <div class="hist27">${st27.history.length ? st27.history.map(h => `<div><span>${esc(dt(h.at))}${h.by ? ' · ' + esc(h.by) : ''}</span><button class="btn sm" data-restore="${h.i}"><i class="fa-solid fa-rotate-left"></i> Przywróć</button></div>`).join('') : '<p class="muted small">Brak wcześniejszych wersji.</p>'}</div></div>
        </div>
      </div>
      <div class="save27"><small data-st>${st27.dirty ? 'Masz niezapisane zmiany.' : 'Wszystko zapisane.'}</small><div class="btn-row"><button class="btn" data-reset ${st27.dirty ? '' : 'disabled'}>Cofnij zmiany</button><button class="btn primary" data-save><i class="fa-solid fa-cloud-arrow-up"></i> Zapisz i opublikuj</button></div></div>`;
    bind(el);
  }

  function touch(el, redraw) {
    st27.dirty = true;
    if (redraw) return draw(el);
    $('[data-pv]', el).innerHTML = previewHtml(st27.content);
    $('[data-st]', el).textContent = 'Masz niezapisane zmiany.';
    $('[data-reset]', el).disabled = false;
  }

  function bind(el) {
    const c = st27.content;
    $$('[data-tb]', el).forEach(inp => inp.addEventListener(inp.type === 'checkbox' || inp.tagName === 'SELECT' || inp.type === 'date' ? 'change' : 'input', () => {
      c.topbar[inp.dataset.tb] = inp.type === 'checkbox' ? inp.checked : (inp.value || (inp.type === 'date' ? null : ''));
      touch(el);
    }));
    $$('[data-pr]', el).forEach(inp => inp.addEventListener(inp.type === 'checkbox' ? 'change' : 'input', () => {
      c.pricing[inp.dataset.pr] = inp.type === 'checkbox' ? inp.checked : inp.value;
      touch(el);
    }));
    $$('.pr27-row', el).forEach(row => {
      const it = c.pricing.items[Number(row.dataset.i)];
      $$('[data-f]', row).forEach(inp => inp.addEventListener(inp.type === 'checkbox' || inp.tagName === 'SELECT' ? 'change' : 'input', () => {
        const f = inp.dataset.f;
        it[f] = inp.type === 'checkbox' ? inp.checked : f === 'price' ? (Number(inp.value) || 0) : inp.value;
        if (f === 'visible') row.classList.toggle('off', !it.visible);
        touch(el);
      }));
      const move = dir => { const a = c.pricing.items, i = a.indexOf(it), j = i + dir; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; touch(el, true); };
      $('[data-up]', row).addEventListener('click', () => move(-1));
      $('[data-down]', row).addEventListener('click', () => move(1));
      $('[data-star]', row).addEventListener('click', () => { const on = !it.highlight; c.pricing.items.forEach(x => { x.highlight = false; }); it.highlight = on; touch(el, true); });
      $('[data-del]', row).addEventListener('click', () => { if (!confirm(`Usunąć pozycję „${it.name || 'bez nazwy'}”?`)) return; c.pricing.items.splice(c.pricing.items.indexOf(it), 1); touch(el, true); });
    });
    $('[data-add]', el).addEventListener('click', () => {
      c.pricing.items.push({ id: 'n' + Date.now().toString(36), icon: 'fa-tag', name: '', price: 0, unit: 'zł', note: '', highlight: false, visible: false });
      touch(el, true);
      const rows = $$('.pr27-row', el); $('[data-f="name"]', rows[rows.length - 1])?.focus();
    });
    $('[data-reset]', el).addEventListener('click', () => views.strona.render(el));
    $('[data-save]', el).addEventListener('click', async e => {
      const btn = e.currentTarget; btn.disabled = true;
      try {
        const r = await RM.api('/api/v27/strona', { method: 'PUT', body: c, label: 'Strona i cennik' });
        Object.assign(st27, { content: r.content, history: r.history, updatedAt: r.updatedAt, updatedBy: RM.state.me?.name || '', dirty: false });
        RM.toast('Zapisano — zmiany są już na stronie');
        draw(el);
      } catch (err) { RM.fail ? RM.fail(err) : RM.toast(err.message, 'error'); btn.disabled = false; }
    });
    $$('[data-restore]', el).forEach(b => b.addEventListener('click', async () => {
      if (st27.dirty && !confirm('Masz niezapisane zmiany. Przywrócić starszą wersję mimo to?')) return;
      try {
        const r = await RM.api(`/api/v27/strona/przywroc/${b.dataset.restore}`, { method: 'POST', label: 'Przywracanie' });
        Object.assign(st27, { content: r.content, history: r.history, updatedAt: r.updatedAt, updatedBy: RM.state.me?.name || '', dirty: false });
        RM.toast('Przywrócono wersję i opublikowano');
        draw(el);
      } catch (err) { RM.fail ? RM.fail(err) : RM.toast(err.message, 'error'); }
    }));
  }

  /* ================================================================== */
  /* Wyniki (analityka 2027)                                              */
  /* ================================================================== */
  let range27 = 'miesiac';
  const RANGE_LABEL = { '7d': '7 dni', miesiac: 'Ten miesiąc', '30d': '30 dni', '90d': '90 dni', '365d': '12 mies.' };
  const chg = v => (v === null || v === undefined ? '<span class="muted small">brak porównania</span>' : `<span class="chg ${v >= 0 ? 'up' : 'down'}"><i class="fa-solid fa-arrow-${v >= 0 ? 'up' : 'down'}"></i> ${Math.abs(v).toLocaleString('pl-PL')}%</span>`);
  const kpi = (label, icon, value, sub, tone) => `<div class="card kpi" ${tone ? `style="--tone:${tone}"` : ''}><div class="kpi-label">${label} <i class="fa-solid ${icon}"></i></div><div class="kpi-value">${value}</div><div class="kpi-sub">${sub}</div></div>`;
  const divName = slug => (window.RV_DIVISIONS?.divisions || []).find(x => x.slug === slug)?.name || slug || 'Bez działu';

  views.wyniki = {
    title: 'Wyniki',
    admin: true,
    async render(el) {
      if (!el.querySelector('.an27')) el.innerHTML = '<div class="skeleton"></div>';
      const d = await RM.api(`/api/v27/analityka?zakres=${range27}`);
      const k = d.kpi;
      const all = d.monthly.concat(d.forecast.map(f => ({ ...f, fc: true })));
      const max = Math.max(1, ...all.map(m => Math.max(m.revenue || 0, (m.costs || 0))));
      const bars = all.map(m => `<div class="c ${m.fc ? 'fc' : ''}" title="${esc(m.label)} ${m.year}: przychód ${money(m.revenue)}${m.fc ? ' (prognoza)' : `, koszty ${money(m.costs)}, zysk ${money(m.profit)}`}">
        <div class="st"><i style="height:${Math.round(((m.revenue || 0) / max) * 100)}%"></i>${m.fc ? '' : `<i class="cost" style="height:${Math.round(((m.costs || 0) / max) * 100)}%"></i>`}</div><small>${esc(m.label)}</small></div>`).join('');
      const f0 = d.funnel[0]?.value || 0;
      const funnel = d.funnel.map(s => `<div><span>${esc(s.label)}</span><span class="b"><i style="width:${f0 ? Math.max(6, Math.round((s.value / f0) * 100)) : 0}%">${s.value}</i></span><strong>${s.ofPrev === null || s.ofPrev === undefined ? '' : s.ofPrev.toLocaleString('pl-PL') + '%'}</strong></div>`).join('');
      const qt = d.quoteTime;
      const qtTxt = qt.count ? (qt.avgMinutes < 120 ? Math.round(qt.avgMinutes) + ' min' : (Math.round(qt.avgMinutes / 6) / 10).toLocaleString('pl-PL') + ' h') : '—';
      const heatMax = Math.max(1, ...d.heat.flat());
      const DAYS = ['pon', 'wt', 'śr', 'czw', 'pt', 'sob', 'nd'];
      const heat = `<div class="hm27"><em></em>${Array.from({ length: 24 }, (_, h) => `<em>${h % 3 === 0 ? h : ''}</em>`).join('')}${d.heat.map((row, i) => `<em style="text-align:left">${DAYS[i]}</em>${row.map((n, h) => `<i title="${DAYS[i]} ${h}:00 — ${n} zapytań" style="opacity:${n ? (0.15 + 0.85 * (n / heatMax)).toFixed(2) : 0.06}"></i>`).join('')}`).join('')}</div>`;
      const fcNext = d.forecast[0];
      el.innerHTML = `<div class="an27">
        <div class="page-head"><div><h1>Wyniki</h1><p>Przychód, koszty, prognoza i skąd przychodzą zlecenia. Okres: ${esc(RANGE_LABEL[range27])}, porównanie z poprzednim takim samym okresem.</p></div>
          <div class="segmented">${Object.entries(RANGE_LABEL).map(([v, l]) => `<button class="${v === range27 ? 'active' : ''}" data-r="${v}">${l}</button>`).join('')}</div></div>
        <div class="kpis">
          ${kpi('Przychód', 'fa-sack-dollar', kzl(k.revenue), chg(k.revenueChange))}
          ${kpi('Zrealizowane zlecenia', 'fa-circle-check', k.count, chg(k.countChange) + ` · śr. ${money(k.avg)}`)}
          ${kpi('Konwersja zapytań', 'fa-filter', k.conversion.toLocaleString('pl-PL') + '%', `poprzednio ${k.conversionPrev.toLocaleString('pl-PL')}%`, '#a78bfa')}
          ${kpi('Marża po kosztach', 'fa-percent', k.margin === null ? '—' : k.margin.toLocaleString('pl-PL') + '%', `koszty ${kzl(k.costs)}`, '#fbbf24')}
          ${kpi('Czas do wyceny', 'fa-stopwatch', qtTxt, qt.count ? `${qt.withinLimit}% w 24 h · ${qt.count} wycen` : 'brak wysłanych wycen', '#60a5fa')}
        </div>
        <div class="row2">
          <div class="card"><h3>Przychód i koszty — 12 miesięcy + prognoza <small>${fcNext ? `${esc(fcNext.label)}: ~${kzl(fcNext.revenue)}` : ''}</small></h3>
            <div class="ch27" style="grid-template-columns:repeat(${all.length},minmax(0,1fr))">${bars}</div>
            <div class="lg27"><span style="--c:var(--accent)">Przychód</span><span style="--c:rgba(248,113,113,.55)">Koszty</span><span style="--c:repeating-linear-gradient(135deg,rgba(52,240,196,.55) 0 4px,rgba(52,240,196,.2) 4px 8px)">Prognoza (sezon r/r × trend)</span></div></div>
          <div class="card"><h3>Od zapytania do opinii <small>${d.cancelled ? `${d.cancelled} anulowanych` : ''}</small></h3><div class="fn27">${funnel}</div></div>
        </div>
        <div class="row3">
          <div class="card"><h3>Źródła zapytań</h3>${d.sources.length ? `<table class="tb27"><tr><th>Źródło</th><th>Zapyt.</th><th>Konw.</th><th style="text-align:right">Przychód</th></tr>${d.sources.map(s => `<tr><td>${esc(s.source)}</td><td>${s.inquiries}</td><td>${s.conversion.toLocaleString('pl-PL')}%</td><td class="n">${kzl(s.revenue)}</td></tr>`).join('')}</table>` : '<p class="muted small">Brak zapytań w tym okresie.</p>'}</div>
          <div class="card"><h3>Działy</h3>${d.divisions.length ? `<table class="tb27"><tr><th>Dział</th><th>Zleceń</th><th style="text-align:right">Przychód</th></tr>${d.divisions.map(x => `<tr><td>${esc(divName(x.division))}</td><td>${x.count}</td><td class="n">${kzl(x.revenue)}</td></tr>`).join('')}</table>` : '<p class="muted small">Brak zakończonych zleceń.</p>'}</div>
          <div class="card"><h3>Ekipa <small>zlecenia · opinie</small></h3>${d.crew.length ? `<table class="tb27"><tr><th>Osoba</th><th>Zleceń</th><th>Opinie</th><th style="text-align:right">Wartość</th></tr>${d.crew.map(x => `<tr><td>${esc(x.name)}</td><td>${x.count}</td><td>${x.reviews}</td><td class="n">${kzl(x.revenue)}</td></tr>`).join('')}</table>` : '<p class="muted small">Brak danych o ekipach.</p>'}</div>
        </div>
        <div class="card" style="padding:18px"><h3>Kiedy przychodzą zapytania ze strony <small>ostatnie 90 dni — planuj dyżur biura i kampanie</small></h3>${heat}</div>
      </div>`;
      $$('[data-r]', el).forEach(b => b.addEventListener('click', () => { range27 = b.dataset.r; views.wyniki.render(el).catch(err => RM.fail ? RM.fail(err) : RM.toast(err.message, 'error')); }));
    }
  };

  /* ================================================================== */
  /* Karty zleceń: postęp, „teraz”, uwaga od biura                        */
  /* ================================================================== */
  const baseCard = RM.taskCard;
  if (typeof baseCard === 'function' && !baseCard.v27) {
    const wrapped = (t, opts) => {
      let html = baseCard(t, opts);
      try {
        const list = (t.checklist || []).filter(c => c.phase !== 'before');
        const done = list.filter(c => c.done).length;
        const next = list.find(c => !c.done);
        const active = t.status === 'progress';
        let extra = '';
        if (list.length && ['planned', 'progress'].includes(t.status)) {
          extra += `<div class="prog27"><span class="b"><i style="width:${Math.round((done / list.length) * 100)}%"></i></span>${done}/${list.length}${active && next ? ` · teraz: ${esc(next.text)}` : ''}</div>`;
        }
        const office = (t.notes || []).filter(n => n.author && n.author !== 'System').slice(-1)[0];
        if (office && ['planned', 'progress'].includes(t.status)) {
          const txt = String(office.text || '');
          extra += `<div class="note27"><i class="fa-solid fa-circle-exclamation"></i><span><b>${esc(office.author)}:</b> ${esc(txt.length > 110 ? txt.slice(0, 110) + '…' : txt)}</span></div>`;
        }
        if (extra) html = html.replace(/(<div class="task-meta">[\s\S]*?<\/div>)(\s*<\/div>\s*<div class="task-side">)/, `$1${extra}$2`);
        if (active) {
          html = html.replace('<button class="task"', '<button class="task now27"');
          html = html.replace('<div class="task-title">', '<div class="task-title"><span class="now-tag27">TERAZ</span>');
        }
      } catch { /* zostaje zwykła karta */ }
      return html;
    };
    wrapped.v27 = true;
    RM.taskCard = wrapped;
  }

  /* Uprawnienia widoków 2027 (backend: lib/v11-input.js) */
  if (RM.ROUTE_PERM) Object.assign(RM.ROUTE_PERM, { strona: 'sales', wyniki: 'finance' });
})();
