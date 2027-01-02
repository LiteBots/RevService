/* RevMi 2027 — Zespoły: pulpit i finanse pracownika, saldo, akceptacja zamknięć, taski, scalone moduły (zakładki) */
'use strict';

(function () {
  const RM = window.RM;
  const { esc, $, $$ } = RM;
  const S = RM.state;
  const views = RM.views;

  S.teamCounts = S.teamCounts || { approvals: 0, todos: 0 };

  const KIND = {
    pay: { label: 'Zarobek', icon: 'fa-money-bill-wave', tone: '' },
    bonus: { label: 'Premia', icon: 'fa-gift', tone: 'green' },
    deduction: { label: 'Potrącenie', icon: 'fa-minus', tone: 'red' },
    advance: { label: 'Zaliczka', icon: 'fa-forward', tone: 'orange' }
  };
  const MODES = [['amount', 'Kwota'], ['hours', 'Godziny × stawka'], ['piece', 'Akord (ilość × stawka)'], ['day', 'Dniówki × stawka']];
  const PRIO = { high: 'Pilne', normal: 'Normalny', low: 'Niski' };

  const plural = (n, one, few, many) => (n === 1 ? one : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) ? few : many);
  const empty = (icon, title, text, action = '') => `<div class="empty"><i class="fa-solid ${icon}"></i><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`;
  const firstName = n => String(n || '').trim().split(/\s+/)[0] || '';
  const num = v => Number(String(v ?? '').replace(',', '.').replace(/\s/g, ''));
  const round2 = v => Math.round((Number(v) || 0) * 100) / 100;
  const role = () => RM.role();
  const isOffice = () => ['admin', 'dispatcher'].includes(role());
  const isLeader = () => role() === 'manager';
  const canPay = () => RM.can('payroll', true);
  const seesSaldo = () => RM.can('payroll') || isLeader();

  /* ------------------------------------------------------------------ */
  /* Liczniki (menu)                                                     */
  /* ------------------------------------------------------------------ */
  RM.refreshTeamCounts = async () => {
    try {
      S.teamCounts = await RM.api('/api/zespoly/liczniki');
      if (RM.rerenderNav) RM.rerenderNav();
    } catch { /* offline */ }
  };

  /* ------------------------------------------------------------------ */
  /* Akceptacja zamknięć — oznaczenia i panel w szczegółach zlecenia     */
  /* ------------------------------------------------------------------ */
  RM.canApprove = t => isOffice() || (isLeader() && t.branch && String(t.branch) === String(S.me?.branch || ''));

  RM.approvalBadge = (t, compact = false) => {
    const st = t?.approval?.state;
    if (t.status === 'completed' && st === 'pending') return `<span class="badge plain tone-orange" title="Zamknięte przez ekipę — czeka na akceptację"><i class="fa-solid fa-hourglass-half"></i>${compact ? 'Akcept.' : 'Do akceptacji'}</span>`;
    if (t.status !== 'completed' && st === 'rejected') return `<span class="badge plain zs-tone-red" title="${esc(t.approval.note || '')}"><i class="fa-solid fa-rotate-left"></i>Do poprawy</span>`;
    return '';
  };

  RM.approvalPanel = t => {
    const a = t.approval || {};
    if (t.status === 'completed' && a.state === 'pending') {
      const who = `${esc(a.requestedBy || 'Ekipa')} · ${esc(RM.ago(a.requestedAt))}`;
      if (!RM.canApprove(t)) return `<div class="alert zs-panel"><i class="fa-solid fa-hourglass-half"></i><div><strong>Czeka na akceptację</strong><p>Zamknięte przez ${who}. Administrator lub lider zespołu sprawdzi zdjęcia.</p></div></div>`;
      return `<div class="alert zs-panel"><i class="fa-solid fa-user-check"></i><div style="flex:1"><strong>Zamknięcie do akceptacji</strong><p>Zamknięte przez ${who}. Sprawdź zdjęcia i raport poniżej.</p>
        <div class="btn-row" style="margin-top:10px"><button class="btn sm primary" data-zs-approve="${esc(RM.id(t))}"><i class="fa-solid fa-check"></i> Akceptuj</button><button class="btn sm" data-zs-reject="${esc(RM.id(t))}"><i class="fa-solid fa-rotate-left"></i> Do poprawy</button></div></div></div>`;
    }
    if (t.status !== 'completed' && a.state === 'rejected') return `<div class="alert red zs-panel"><i class="fa-solid fa-rotate-left"></i><div><strong>Do poprawy</strong><p>${esc(a.note || '')} — ${esc(a.decidedBy || '')}. Popraw i zamknij zlecenie ponownie.</p></div></div>`;
    if (t.status === 'completed' && a.noPhotosReason) return `<div class="alert zs-panel"><i class="fa-solid fa-camera-slash"></i><div><strong>Zamknięte bez zdjęć</strong><p>${esc(a.noPhotosReason)} — ${esc(a.decidedBy || '')}</p></div></div>`;
    return '';
  };

  function payRowsHtml(t) {
    const workers = (t.workers || []).filter(w => w.employee);
    if (!workers.length) return '<p class="muted small">Do zlecenia nie przypisano osób z zespołu — kwoty dopiszesz później w Saldzie.</p>';
    return `<div class="zs-payrows">${workers.map(w => `<div class="zs-payrow" data-emp="${esc(w.employee)}">
        <span class="zs-payname"><span class="avatar sm">${esc(RM.initials(w.name))}</span>${esc(w.name)}</span>
        <select data-f="mode" aria-label="Sposób rozliczenia">${MODES.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select>
        <input data-f="amount" inputmode="decimal" placeholder="kwota zł" aria-label="Kwota">
        <input data-f="qty" inputmode="decimal" placeholder="${t.hoursWorked ? esc(String(t.hoursWorked).replace('.', ',')) + ' h' : 'ilość'}" aria-label="Ilość" hidden>
        <input data-f="rate" inputmode="decimal" placeholder="stawka zł" aria-label="Stawka" hidden>
        <b data-f="sum" class="nowrap">—</b>
      </div>`).join('')}</div>`;
  }

  function wirePayRows(root) {
    const update = row => {
      const mode = $('[data-f=mode]', row).value;
      $('[data-f=amount]', row).hidden = mode !== 'amount';
      $('[data-f=qty]', row).hidden = mode === 'amount';
      $('[data-f=rate]', row).hidden = mode === 'amount';
      const v = mode === 'amount' ? num($('[data-f=amount]', row).value) : num($('[data-f=qty]', row).value) * num($('[data-f=rate]', row).value);
      $('[data-f=sum]', row).textContent = Number.isFinite(v) && v > 0 ? RM.money(round2(v)) : '—';
    };
    $$('.zs-payrow', root).forEach(row => {
      update(row);
      row.addEventListener('input', () => update(row));
      row.addEventListener('change', () => update(row));
    });
  }
  const readPayRows = root => $$('.zs-payrow', root).map(row => ({
    employee: row.dataset.emp, mode: $('[data-f=mode]', row).value,
    amount: $('[data-f=amount]', row).value, qty: $('[data-f=qty]', row).value, rate: $('[data-f=rate]', row).value
  })).filter(r => (r.mode === 'amount' ? num(r.amount) > 0 : num(r.qty) > 0 && num(r.rate) > 0));

  RM.approveTask = (t, done) => {
    const withPay = canPay();
    RM.form({
      title: 'Akceptuj zamknięcie',
      subtitle: `${t.number || ''} · ${t.name}`,
      fields: [
        { type: 'html', full: true, html: `<p class="muted small" style="margin:0 0 10px">Zlecenie zostanie oznaczone jako zakończone i zaakceptowane.${withPay ? ' Możesz od razu dopisać ekipie zarobek — każdą osobę rozliczasz osobno (kwota, godziny, akord albo dniówki). Puste pola = bez dopisywania.' : ''}</p>${withPay ? payRowsHtml(t) : ''}` },
        { name: 'note', label: 'Uwaga dla ekipy (opcjonalnie)', full: true, placeholder: 'np. dobra robota!' }
      ],
      submitLabel: 'Akceptuj',
      onRender: form => wirePayRows(form),
      async onSubmit(data, form) {
        const rows = withPay ? readPayRows(form) : [];
        const r = await RM.api(`/api/zespoly/akceptacje/${RM.id(t)}`, { method: 'POST', body: { decision: 'approve', note: data.note, rows } });
        RM.upsertTask(r.task);
        RM.toast(r.paid ? `Zaakceptowano · dopisano do salda ${r.paid} ${plural(r.paid, 'osobie', 'osobom', 'osobom')}` : 'Zaakceptowano');
        RM.refreshTeamCounts();
        RM.refreshDrawer?.();
        done ? done() : RM.rerender();
      }
    });
  };

  RM.rejectTask = (t, done) => {
    RM.form({
      title: 'Odeślij do poprawy',
      subtitle: `${t.number || ''} · ${t.name}`,
      fields: [{ name: 'note', label: 'Co trzeba poprawić?', type: 'textarea', full: true, required: true, placeholder: 'np. brak zdjęcia „po” z drugiego pokoju' }],
      submitLabel: 'Odeślij',
      async onSubmit(data) {
        const r = await RM.api(`/api/zespoly/akceptacje/${RM.id(t)}`, { method: 'POST', body: { decision: 'reject', note: data.note } });
        RM.upsertTask(r.task);
        RM.toast('Odesłano ekipie do poprawy');
        RM.refreshTeamCounts();
        RM.refreshDrawer?.();
        done ? done() : RM.rerender();
      }
    });
  };

  document.addEventListener('click', e => {
    const ok = e.target.closest('[data-zs-approve]');
    const no = e.target.closest('[data-zs-reject]');
    if (!ok && !no) return;
    const id = (ok || no).dataset[ok ? 'zsApprove' : 'zsReject'];
    const t = RM.task(id) || S.zsApprovals?.find(x => RM.id(x) === id);
    if (!t) return;
    e.preventDefault();
    (ok ? RM.approveTask : RM.rejectTask)(t, S.zsAfterDecision);
  });

  /* ------------------------------------------------------------------ */
  /* Dopisz do salda                                                     */
  /* ------------------------------------------------------------------ */
  RM.saldoForm = (preset = {}, done) => {
    const people = S.employees.filter(e => e.active !== false);
    const teams = (S.branches || []).filter(b => people.some(e => String(e.branch || '') === RM.id(b)));
    RM.form({
      title: 'Dopisz do salda',
      subtitle: 'Kwoty wpisujesz ręcznie — każde zlecenie i stanowisko rozlicza się inaczej',
      values: { kind: 'pay', mode: 'amount', date: new Date().toISOString(), employees: preset.employees || [], task: preset.task || '' },
      fields: [
        { name: 'kind', label: 'Rodzaj', type: 'select', options: Object.entries(KIND).map(([k, v]) => [k, v.label]), hint: 'Zaliczka = pieniądze już wydane pracownikowi (zmniejsza „do odebrania”).' },
        { name: 'mode', label: 'Sposób rozliczenia', type: 'select', options: MODES },
        { type: 'html', full: true, html: teams.length ? `<div class="zs-quick"><span class="label">Szybki wybór</span>${teams.map(b => `<button type="button" class="chip text" data-team="${esc(RM.id(b))}" style="--bc:${esc(b.color || '#03F0BE')}"><i class="fa-solid fa-people-group"></i>${esc(b.name)}</button>`).join('')}<button type="button" class="chip text" data-team="none">Bez zaznaczenia</button></div>` : '' },
        { name: 'employees', label: 'Komu (każda zaznaczona osoba dostaje tę samą kwotę)', type: 'picks', full: true, options: people.map(e => ({ value: e._id, label: e.name, avatar: true, color: e.color })) },
        { name: 'amount', label: 'Kwota na osobę (zł)', inputmode: 'decimal', placeholder: 'np. 350' },
        { name: 'qty', label: 'Ilość (godziny / sztuki / dni)', inputmode: 'decimal', placeholder: 'np. 7,5' },
        { name: 'rate', label: 'Stawka (zł)', inputmode: 'decimal', placeholder: 'np. 32' },
        { name: 'task', label: 'Zlecenie (opcjonalnie)', type: 'select', full: true, options: [['', '— bez zlecenia —'], ...S.tasks.filter(t => ['completed', 'progress', 'planned'].includes(t.status)).sort((a, b) => new Date(b.dateStart) - new Date(a.dateStart)).slice(0, 120).map(t => [t._id, `${t.number || ''} · ${t.name}`])] },
        { name: 'description', label: 'Opis', full: true, placeholder: 'np. nadgodziny, premia za opinię, akord — montaż szaf' },
        { name: 'date', label: 'Data', type: 'date' },
        { type: 'html', full: true, html: '<div class="zs-preview" data-preview>Zaznacz osoby i wpisz kwotę.</div>' }
      ],
      submitLabel: 'Dopisz',
      onRender(form) {
        const f = form.elements;
        const update = () => {
          const mode = f.mode.value;
          f.amount.closest('.field').hidden = mode !== 'amount';
          f.qty.closest('.field').hidden = mode === 'amount';
          f.rate.closest('.field').hidden = mode === 'amount';
          const n = $$('input[name="employees"]:checked', form).length;
          const each = mode === 'amount' ? num(f.amount.value) : num(f.qty.value) * num(f.rate.value);
          const kind = KIND[f.kind.value]?.label || '';
          $('[data-preview]', form).innerHTML = n && each > 0
            ? `<b>${esc(kind)}</b>: ${n} ${plural(n, 'osoba', 'osoby', 'osób')} × ${esc(RM.money(round2(each)))} = <b>${esc(RM.money(round2(n * each)))}</b>`
            : 'Zaznacz osoby i wpisz kwotę.';
        };
        form.addEventListener('input', update);
        form.addEventListener('change', update);
        $$('[data-team]', form).forEach(btn => btn.addEventListener('click', () => {
          $$('input[name="employees"]', form).forEach(i => {
            const e = RM.employee(i.value);
            i.checked = btn.dataset.team !== 'none' && String(e?.branch || '') === btn.dataset.team;
            i.closest('.pick').classList.toggle('on', i.checked);
          });
          update();
        }));
        update();
      },
      async onSubmit(data) {
        if (!data.employees.length) throw new Error('Zaznacz przynajmniej jedną osobę');
        const rows = data.employees.map(employee => ({ employee, mode: data.mode, amount: data.amount, qty: data.qty, rate: data.rate }));
        const r = await RM.api('/api/zespoly/saldo', { method: 'POST', body: { rows, kind: data.kind, task: data.task || null, description: data.description, date: data.date } });
        RM.toast(`Dopisano ${r.created} ${plural(r.created, 'pozycję', 'pozycje', 'pozycji')}`);
        done?.();
      }
    });
  };
  // Stary przycisk „Dodaj wypłatę” w Rozliczeniach otwiera nowy formularz
  RM.payForm = (preset = null, done) => RM.saldoForm({ employees: preset?.employee ? [preset.employee] : [], task: preset?.task || '' }, done);

  /* ------------------------------------------------------------------ */
  /* Wspólne: lista zleceń zespołu                                       */
  /* ------------------------------------------------------------------ */
  const upcomingTeam = (days = 30) => {
    const from = RM.startOfDay(new Date());
    const to = new Date(from); to.setDate(to.getDate() + days);
    return S.tasks.filter(t => ['planned', 'progress'].includes(t.status) && new Date(t.dateStart) >= from && new Date(t.dateStart) < to)
      .sort((a, b) => new Date(a.dateStart) - new Date(b.dateStart));
  };

  function monthBars(series = []) {
    const max = Math.max(1, ...series.map(m => m.earned));
    const label = key => new Date(key + '-01T12:00:00').toLocaleDateString('pl-PL', { month: 'short' }).replace('.', '');
    return `<div class="zs-bars">${series.map((m, i) => `<div class="zs-bar ${i === series.length - 1 ? 'now' : ''}" title="${esc(label(m.key))}: ${esc(RM.money(m.earned))}"><span class="zs-bar-v">${m.earned ? esc(RM.money(Math.round(m.earned))) : ''}</span><i style="height:${Math.max(2, (m.earned / max) * 100)}%"></i><small>${esc(label(m.key))}</small></div>`).join('')}</div>`;
  }

  function todoRow(t, { compact = false } = {}) {
    const due = t.dueAt ? new Date(t.dueAt) : null;
    const late = due && !t.done && due < new Date();
    return `<div class="zs-todo ${t.done ? 'done' : ''} ${late ? 'late' : ''}">
      <label class="zs-check"><input type="checkbox" data-todo-done="${esc(t._id)}" ${t.done ? 'checked' : ''} aria-label="Zrobione"><span></span></label>
      <div class="zs-todo-main" ${compact ? '' : `data-todo-edit="${esc(t._id)}"`}><strong>${t.priority === 'high' ? '<i class="fa-solid fa-bolt prio-high"></i> ' : ''}${esc(t.title)}</strong>
        <small>${due ? `<span class="${late ? 'zs-late' : ''}"><i class="fa-regular fa-clock"></i> ${esc(RM.relDay(due))} ${esc(RM.fmt.time.format(due))}</span>` : ''}${t.assigneeName ? `<span><i class="fa-regular fa-user"></i> ${esc(t.assigneeName)}</span>` : '<span><i class="fa-solid fa-people-group"></i> cały zespół</span>'}${t.branch && RM.branch(t.branch) ? `<span>${esc(RM.branch(t.branch).name)}</span>` : ''}${t.taskNumber ? `<span><i class="fa-solid fa-clipboard-list"></i> ${esc(t.taskNumber)}</span>` : ''}${t.done && t.doneBy ? `<span><i class="fa-solid fa-check"></i> ${esc(t.doneBy)}</span>` : ''}</small>
        ${!compact && t.notes ? `<p>${esc(t.notes)}</p>` : ''}</div>
    </div>`;
  }

  function wireTodos(root, list, refresh) {
    $$('[data-todo-done]', root).forEach(cb => cb.addEventListener('change', async () => {
      try {
        await RM.api('/api/zespoly/taski/' + cb.dataset.todoDone, { method: 'PATCH', body: { done: cb.checked } });
        RM.toast(cb.checked ? 'Zrobione 👍' : 'Przywrócono');
        RM.refreshTeamCounts();
        refresh?.();
      } catch (err) { cb.checked = !cb.checked; RM.fail(err); }
    }));
    $$('[data-todo-edit]', root).forEach(el => el.addEventListener('click', () => todoForm(list.find(t => t._id === el.dataset.todoEdit), refresh)));
  }

  /* ------------------------------------------------------------------ */
  /* Pulpit pracownika                                                   */
  /* ------------------------------------------------------------------ */
  views.moje = {
    title: 'Mój pulpit',
    async render(el) {
      const hour = new Date().getHours();
      const hello = hour < 12 ? 'Dzień dobry' : hour < 18 ? 'Cześć' : 'Dobry wieczór';
      const team = RM.branch(S.me?.branch);
      if (!el.querySelector('.zs-home')) el.innerHTML = '<div class="skeleton"></div>';
      const [fin, todos, pushState] = await Promise.all([
        RM.selfId() ? RM.api('/api/zespoly/me/finanse').catch(() => null) : null,
        RM.api('/api/zespoly/taski').catch(() => ({ todos: [] })),
        RM.push.status()
      ]);
      const s = fin?.summary;
      const diff = s ? round2(s.month - s.prevMonth) : 0;
      const today = upcomingTeam(1).filter(t => RM.sameDay(new Date(t.dateStart), new Date()));
      const next = upcomingTeam(30).filter(t => !RM.sameDay(new Date(t.dateStart), new Date())).slice(0, 6);
      const fix = S.tasks.filter(t => t.status !== 'completed' && t.approval?.state === 'rejected');
      const waiting = S.tasks.filter(t => t.status === 'completed' && t.approval?.state === 'pending');
      const myTodos = (todos.todos || []).slice(0, 6);

      el.innerHTML = `<div class="zs-home">
        <div class="page-head"><div><h1>${hello}, ${esc(firstName(S.me.name))}</h1><p>${esc(RM.fmt.dayLong.format(new Date()))}${team ? ' · ' + RM.branchBadge(team._id) : ''}</p></div></div>

        <section class="zs-hero">
          <a class="zs-hero-main" href="#/moje-finanse">
            <span class="zs-hero-label"><i class="fa-solid fa-wallet"></i> Zarobione w tym miesiącu</span>
            <strong class="zs-hero-value">${s ? esc(RM.money(s.month)) : '—'}</strong>
            <span class="zs-hero-sub">${s ? (s.prevMonth ? `${diff >= 0 ? '▲' : '▼'} ${esc(RM.money(Math.abs(diff)))} vs poprzedni miesiąc` : 'pierwszy miesiąc w RevMi') : 'Konto bez profilu pracownika'}</span>
          </a>
          <div class="zs-hero-side">
            <a class="zs-mini accent" href="#/moje-finanse"><small>Do odebrania</small><b>${s ? esc(RM.money(s.balance.toCollect)) : '—'}</b></a>
            <a class="zs-mini" href="#/moje-finanse"><small>Dziś</small><b>${s ? esc(RM.money(s.today)) : '—'}</b></a>
            <a class="zs-mini" href="#/moje-finanse"><small>Ten tydzień</small><b>${s ? esc(RM.money(s.week)) : '—'}</b></a>
          </div>
        </section>

        ${pushState !== 'on' ? '<div class="alert accent" style="margin-bottom:16px"><i class="fa-solid fa-bell"></i><div style="flex:1"><strong>Włącz powiadomienia</strong><p>Dostaniesz przypomnienia o zleceniach zespołu, taskach i akceptacjach.</p></div><a class="btn sm primary" href="#/powiadomienia">Włącz</a></div>' : ''}
        ${fix.map(t => `<button class="alert red zs-alert-btn" data-task="${esc(RM.id(t))}"><i class="fa-solid fa-rotate-left"></i><div><strong>Do poprawy: ${esc(t.name)}</strong><p>${esc(t.approval.note || '')} — ${esc(t.approval.decidedBy || '')}</p></div></button>`).join('')}

        <div class="dash">
          <div class="stack">
            <section class="card pad"><div class="card-head"><div><h2>Najbliższe zlecenia</h2><p>${team ? esc(team.name) : 'Ekipa główna'} — wszyscy widzicie te same zlecenia</p></div><a class="link" href="#/kalendarz">Kalendarz →</a></div>
              ${today.length ? `<div class="zs-sub">Dziś</div><div class="task-list">${today.map(t => RM.taskCard(t)).join('')}</div>` : ''}
              ${next.length ? `<div class="zs-sub">Kolejne dni</div><div class="task-list">${next.map(t => RM.taskCard(t, { showDay: true })).join('')}</div>` : ''}
              ${!today.length && !next.length ? empty('fa-mug-hot', 'Brak zaplanowanych zleceń', 'Gdy zespół dostanie zlecenie, pojawi się tutaj i dostaniesz powiadomienie.') : ''}</section>
          </div>
          <div class="stack">
            <section class="card pad"><div class="card-head"><div><h2>Taski</h2><p>Twoje i całego zespołu</p></div><a class="link" href="#/taski">Wszystkie →</a></div>
              <div class="zs-todos">${myTodos.map(t => todoRow(t, { compact: true })).join('') || '<p class="muted small">Nic do zrobienia 🎉</p>'}</div></section>
            ${waiting.length ? `<section class="card pad"><div class="card-head"><div><h2>Czeka na akceptację</h2><p>Zamknięte przez zespół</p></div></div><div class="task-list">${waiting.slice(0, 4).map(t => RM.taskCard(t, { showDay: true })).join('')}</div></section>` : ''}
          </div>
        </div></div>`;
      wireTodos(el, myTodos, () => views.moje.render(el));
    }
  };

  // Lider zespołu też zaczyna od własnego pulpitu (zarobki + zlecenia zespołu), resztę ma w menu.
  const officePulpit = views.pulpit.render;
  views.pulpit.render = function (el) {
    if (isLeader()) return views.moje.render(el);
    return officePulpit.call(this, el);
  };

  /* ------------------------------------------------------------------ */
  /* Moje finanse                                                        */
  /* ------------------------------------------------------------------ */
  const PERIODS = [['today', 'Dziś'], ['week', 'Tydzień'], ['month', 'Miesiąc'], ['year', 'Rok'], ['all', 'Cały okres']];
  function periodFrom(p) {
    const now = new Date();
    const d = RM.startOfDay(now);
    if (p === 'today') return d;
    if (p === 'week') { d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; }
    if (p === 'month') return new Date(now.getFullYear(), now.getMonth(), 1);
    if (p === 'year') return new Date(now.getFullYear(), 0, 1);
    return null;
  }

  views['moje-finanse'] = {
    title: 'Moje finanse',
    async render(el) {
      if (!RM.selfId()) { el.innerHTML = empty('fa-user-slash', 'Brak profilu pracownika', 'To konto nie jest powiązane z osobą w zespole.'); return; }
      if (!el.querySelector('.zs-fin')) el.innerHTML = '<div class="skeleton"></div>';
      const data = await RM.api('/api/zespoly/me/finanse');
      const s = data.summary;
      const period = S.ui.zsPeriod || 'month';
      const from = periodFrom(period);
      const list = data.entries.filter(p => !from || new Date(p.date) >= from);
      const big = { today: s.today, week: s.week, month: s.month, year: s.year, all: s.all }[period];
      const periodLabel = { today: 'dziś', week: 'w tym tygodniu', month: 'w tym miesiącu', year: 'w tym roku', all: 'od początku pracy' }[period];

      el.innerHTML = `<div class="zs-fin">
        <div class="page-head"><div><h1>Moje finanse</h1><p>${esc(data.name)}${data.branch ? ' · ' + RM.branchBadge(data.branch._id) : ''}</p></div></div>
        <div class="segmented zs-periods">${PERIODS.map(([k, l]) => `<button data-period="${k}" class="${period === k ? 'active' : ''}">${l}</button>`).join('')}</div>

        <section class="zs-hero">
          <div class="zs-hero-main">
            <span class="zs-hero-label"><i class="fa-solid fa-sack-dollar"></i> Zarobione ${esc(periodLabel)}</span>
            <strong class="zs-hero-value">${esc(RM.money(big))}</strong>
            <span class="zs-hero-sub">${list.filter(p => p.kind !== 'advance').length} ${plural(list.filter(p => p.kind !== 'advance').length, 'pozycja', 'pozycje', 'pozycji')}</span>
          </div>
          <div class="zs-hero-side">
            <div class="zs-mini accent"><small>Do odebrania</small><b>${esc(RM.money(s.balance.toCollect))}</b>${s.balance.advances ? `<em>po odjęciu zaliczek ${esc(RM.money(s.balance.advances))}</em>` : ''}</div>
            <div class="zs-mini"><small>Wypłacono łącznie</small><b>${esc(RM.money(s.paidOut))}</b></div>
            <div class="zs-mini"><small>Cały okres</small><b>${esc(RM.money(s.all))}</b></div>
          </div>
        </section>

        <div class="zs-grid4">
          <div class="card zs-stat"><small>Dziś</small><b>${esc(RM.money(s.today))}</b></div>
          <div class="card zs-stat"><small>Tydzień</small><b>${esc(RM.money(s.week))}</b></div>
          <div class="card zs-stat"><small>Miesiąc</small><b>${esc(RM.money(s.month))}</b><em>poprzedni: ${esc(RM.money(s.prevMonth))}</em></div>
          <div class="card zs-stat"><small>Rok ${new Date().getFullYear()}</small><b>${esc(RM.money(s.year))}</b></div>
        </div>

        <section class="card pad" style="margin-bottom:16px"><div class="card-head"><div><h2>Ostatnie 12 miesięcy</h2><p>Zarobki (bez zaliczek)</p></div></div>${monthBars(s.series)}</section>

        <div class="dash">
          <div class="stack">
            <section class="card pad"><div class="card-head"><div><h2>Historia</h2><p>${esc(PERIODS.find(p => p[0] === period)[1])}</p></div></div>
              <div class="rows">${list.map(p => {
                const k = KIND[p.kind] || KIND.pay;
                const neg = p.kind === 'deduction' || p.kind === 'advance';
                return `<div class="row"><span class="row-icon ${k.tone}"><i class="fa-solid ${k.icon}"></i></span><span class="row-main"><strong>${esc(k.label)}${p.taskNumber ? ` · <span class="mono">${esc(p.taskNumber)}</span>` : ''}</strong><small>${esc(p.description || '')} · ${esc(RM.fmt.date.format(new Date(p.date)))}</small></span>
                  <span class="zs-amt ${neg ? 'neg' : ''}">${neg ? '−' : '+'}${esc(RM.money(Math.abs(p.amount)))}<small>${p.settled ? '<i class="fa-solid fa-check"></i> wypłacone' : 'do odebrania'}</small></span></div>`;
              }).join('') || '<p class="muted small">Brak pozycji w tym okresie.</p>'}</div></section>
          </div>
          <div class="stack">
            <section class="card pad"><div class="card-head"><div><h2>Wypłaty</h2><p>Rozliczenia z firmą</p></div></div>
              <div class="rows">${s.payouts.map(p => `<div class="row"><span class="row-icon green"><i class="fa-solid fa-hand-holding-dollar"></i></span><span class="row-main"><strong>${esc(RM.money(p.paid))}</strong><small>${esc(RM.fmt.date.format(new Date(p.at)))} · ${p.count} ${plural(p.count, 'pozycja', 'pozycje', 'pozycji')}${p.advances ? ` · w tym zaliczki ${esc(RM.money(p.advances))}` : ''}</small></span><span class="mono muted small">${esc(p.settlement)}</span></div>`).join('') || '<p class="muted small">Jeszcze nie było wypłat.</p>'}</div></section>
            <div class="alert"><i class="fa-solid fa-circle-info"></i><div><strong>Jak to działa?</strong><p>Zarobki dopisuje administrator po zleceniu (kwota, godziny, akord albo dniówka). „Do odebrania” zeruje się, gdy dostaniesz wypłatę.</p></div></div>
          </div>
        </div></div>`;
      $$('[data-period]', el).forEach(b => b.addEventListener('click', () => { S.ui.zsPeriod = b.dataset.period; views['moje-finanse'].render(el); }));
    }
  };

  /* ------------------------------------------------------------------ */
  /* Taski                                                               */
  /* ------------------------------------------------------------------ */
  function todoForm(todo, done) {
    const manage = isOffice() || isLeader();
    const people = S.employees.filter(e => e.active !== false && (!isLeader() || String(e.branch || '') === String(S.me?.branch || '')));
    RM.form({
      title: todo ? 'Edytuj task' : 'Nowy task',
      subtitle: manage ? 'Dla jednej osoby albo dla całego zespołu' : 'Task dla siebie (przypomnienie)',
      values: { priority: 'normal', ...(todo || {}), assignee: todo?.assignee ? String(todo.assignee) : '', branch: todo?.branch ? String(todo.branch) : (isLeader() ? String(S.me?.branch || '') : ''), task: todo?.task ? String(todo.task) : '' },
      fields: [
        { name: 'title', label: 'Co jest do zrobienia?', required: true, full: true, placeholder: 'np. Umyć busa, sprawdzić pasy transportowe' },
        ...(manage ? [
          { name: 'assignee', label: 'Kto', type: 'select', options: [['', '— cały zespół —'], ...people.map(e => [e._id, e.name])] },
          ...(isOffice() ? [{ name: 'branch', label: 'Zespół (gdy dla całego zespołu)', type: 'select', options: RM.branchOptions() }] : [])
        ] : []),
        { name: 'dueAt', label: 'Termin', type: 'datetime-local' },
        { name: 'priority', label: 'Priorytet', type: 'select', options: Object.entries(PRIO) },
        { name: 'task', label: 'Dotyczy zlecenia (opcjonalnie)', type: 'select', full: true, options: [['', '— nie dotyczy —'], ...upcomingTeam(60).map(t => [t._id, `${RM.fmt.day.format(new Date(t.dateStart))} · ${t.name}`])] },
        { name: 'notes', label: 'Szczegóły', type: 'textarea', full: true }
      ],
      submitLabel: todo ? 'Zapisz' : 'Dodaj task',
      danger: todo ? { label: 'Usuń', confirm: 'Usunąć task?', action: async () => { await RM.api('/api/zespoly/taski/' + todo._id, { method: 'DELETE' }); RM.toast('Usunięto'); RM.refreshTeamCounts(); done?.(); } } : null,
      async onSubmit(data) {
        const body = { ...data, dueAt: data.dueAt || null, task: data.task || null };
        if (!manage) { delete body.assignee; delete body.branch; }
        if (body.assignee) delete body.branch;
        await RM.api(todo ? '/api/zespoly/taski/' + todo._id : '/api/zespoly/taski', { method: todo ? 'PATCH' : 'POST', body });
        RM.toast(todo ? 'Zapisano' : 'Dodano task');
        RM.refreshTeamCounts();
        done?.();
      }
    });
  }
  RM.todoForm = todoForm;

  views.taski = {
    title: 'Taski',
    async render(el) {
      const ui = S.ui;
      const showDone = ui.zsTodoDone === true;
      const scopeSel = ui.zsTodoScope || 'all';
      if (!el.querySelector('.zs-todo-page')) el.innerHTML = '<div class="skeleton"></div>';
      const { todos } = await RM.api('/api/zespoly/taski' + (showDone ? '?done=1' : ''));
      const me = RM.selfId();
      const list = todos.filter(t => scopeSel === 'mine' ? String(t.assignee || '') === me : scopeSel === 'team' ? !t.assignee : true);
      const now = new Date();
      const endToday = RM.startOfDay(now); endToday.setDate(endToday.getDate() + 1);
      const groups = showDone ? [['Zrobione', list]] : [
        ['Po terminie', list.filter(t => t.dueAt && new Date(t.dueAt) < now)],
        ['Dziś', list.filter(t => t.dueAt && new Date(t.dueAt) >= now && new Date(t.dueAt) < endToday)],
        ['Później', list.filter(t => t.dueAt && new Date(t.dueAt) >= endToday)],
        ['Bez terminu', list.filter(t => !t.dueAt)]
      ];
      el.innerHTML = `<div class="zs-todo-page">
        <div class="page-head"><div><h1>Taski</h1><p>Zadania wewnętrzne — dla osoby albo całego zespołu</p></div>
          <div class="page-actions"><button class="btn primary" id="zsTodoNew"><i class="fa-solid fa-plus"></i> Nowy task</button></div></div>
        <div class="btn-row" style="margin-bottom:14px;flex-wrap:wrap">
          <div class="segmented">${[['all', 'Wszystkie'], ['mine', 'Moje'], ['team', 'Zespołowe']].map(([k, l]) => `<button data-scope="${k}" class="${scopeSel === k ? 'active' : ''}">${l}</button>`).join('')}</div>
          <div class="segmented"><button data-done="0" class="${showDone ? '' : 'active'}">Do zrobienia</button><button data-done="1" class="${showDone ? 'active' : ''}">Zrobione</button></div>
        </div>
        ${list.length ? groups.filter(g => g[1].length).map(([label, items]) => `<section class="card pad" style="margin-bottom:14px"><div class="card-head"><h2>${esc(label)} <span class="muted">${items.length}</span></h2></div><div class="zs-todos">${items.map(t => todoRow(t)).join('')}</div></section>`).join('')
          : empty('fa-list-check', showDone ? 'Brak zrobionych tasków' : 'Wszystko zrobione', showDone ? 'Tu pojawią się odhaczone taski.' : 'Dodaj task dla siebie, osoby albo całego zespołu.')}
      </div>`;
      const refresh = () => views.taski.render(el);
      $('#zsTodoNew', el).addEventListener('click', () => todoForm(null, refresh));
      $$('[data-scope]', el).forEach(b => b.addEventListener('click', () => { ui.zsTodoScope = b.dataset.scope; refresh(); }));
      $$('[data-done]', el).forEach(b => b.addEventListener('click', () => { ui.zsTodoDone = b.dataset.done === '1'; refresh(); }));
      wireTodos(el, todos, refresh);
    }
  };

  /* ------------------------------------------------------------------ */
  /* Akceptacje                                                          */
  /* ------------------------------------------------------------------ */
  views.akceptacje = {
    title: 'Akceptacje',
    async render(el) {
      if (!isOffice() && !isLeader()) { el.innerHTML = empty('fa-lock', 'Brak dostępu', 'Akceptacje widzi administrator, dyspozytor i lider zespołu.'); return; }
      if (!el.querySelector('.zs-acc')) el.innerHTML = '<div class="skeleton"></div>';
      const { tasks, canPay: pay } = await RM.api('/api/zespoly/akceptacje');
      S.zsApprovals = tasks;
      S.zsAfterDecision = () => { S.zsAfterDecision = null; RM.reload().catch(() => null).then(() => views.akceptacje.render(el)); };
      const costSum = c => ['fuel', 'materials', 'disposal', 'other'].reduce((s, k) => s + (Number(c?.[k]) || 0), 0);
      el.innerHTML = `<div class="zs-acc">
        <div class="page-head"><div><h1>Akceptacje</h1><p>Zlecenia zamknięte przez zespoły — sprawdź zdjęcia i zatwierdź${pay ? ', od razu dopisując ekipie zarobek' : ''}.</p></div></div>
        ${tasks.length ? `<div class="zs-acc-list">${tasks.map(t => {
          const photos = t.mediaCount.before + t.mediaCount.after + t.mediaCount.other;
          return `<article class="card zs-acc-card">
            <div class="zs-acc-head"><div style="min-width:0"><div class="btn-row" style="align-items:center;gap:6px">${t.branch ? RM.branchBadge(t.branch) : RM.branchBadge(null, { empty: true })}<span class="mono muted small">${esc(t.number || '')}</span></div>
              <h3>${esc(t.name)}</h3><p class="muted small">Zamknął(a) <b>${esc(t.approval?.requestedBy || '')}</b> · ${esc(RM.ago(t.approval?.requestedAt))}${t.clientName ? ' · ' + esc(t.clientName) : ''}</p></div>
              <button class="icon-btn ghost" data-task="${esc(t._id)}" aria-label="Otwórz zlecenie"><i class="fa-solid fa-up-right-from-square"></i></button></div>
            <div class="zs-photos">${t.mediaIds.map(m => `<a href="/api/tasks/${esc(t._id)}/media/${esc(m.id)}" target="_blank" rel="noopener" class="zs-ph"><img loading="lazy" src="/api/tasks/${esc(t._id)}/media/${esc(m.id)}" alt="Zdjęcie ${esc(m.kind === 'before' ? 'przed' : m.kind === 'after' ? 'po' : '')}"><span>${m.kind === 'before' ? 'przed' : m.kind === 'after' ? 'po' : ''}</span></a>`).join('') || '<span class="muted small">Brak zdjęć</span>'}</div>
            <div class="zs-acc-facts"><span><i class="fa-solid fa-camera"></i> ${photos} ${plural(photos, 'zdjęcie', 'zdjęcia', 'zdjęć')} (przed ${t.mediaCount.before} · po ${t.mediaCount.after})</span>
              ${t.hoursWorked ? `<span><i class="fa-regular fa-clock"></i> ${esc(String(t.hoursWorked).replace('.', ','))} h</span>` : ''}
              <span><i class="fa-solid fa-receipt"></i> koszty ${esc(RM.money(costSum(t.costs)))}</span>
              ${t.cashCollected ? `<span><i class="fa-solid fa-money-bill"></i> pobrano ${esc(RM.money(t.cashCollected))}${t.cashMethod ? ' · ' + esc(t.cashMethod) : ''}</span>` : ''}
              ${(t.workers || []).length ? `<span><i class="fa-solid fa-users"></i> ${esc(t.workers.map(w => w.name).join(', '))}</span>` : ''}</div>
            ${t.completionNote ? `<p class="zs-note">„${esc(t.completionNote)}”</p>` : ''}
            <div class="btn-row"><button class="btn primary" data-zs-approve="${esc(t._id)}"><i class="fa-solid fa-check"></i> Akceptuj</button><button class="btn" data-zs-reject="${esc(t._id)}"><i class="fa-solid fa-rotate-left"></i> Do poprawy</button></div>
          </article>`;
        }).join('')}</div>` : empty('fa-circle-check', 'Wszystko zaakceptowane', 'Gdy zespół zamknie zlecenie, trafi tutaj do sprawdzenia.')}
      </div>`;
    }
  };

  /* ------------------------------------------------------------------ */
  /* Saldo zespołu                                                       */
  /* ------------------------------------------------------------------ */
  views.saldo = {
    title: 'Saldo zespołu',
    async render(el) {
      if (!seesSaldo()) { el.innerHTML = empty('fa-lock', 'Brak dostępu', 'Saldo widzi administrator, księgowa i lider (swój zespół).'); return; }
      if (!el.querySelector('.zs-saldo')) el.innerHTML = '<div class="skeleton"></div>';
      const data = await RM.api('/api/zespoly/saldo');
      const filter = S.ui.zsSaldoTeam || 'all';
      const teams = data.branches.filter(b => data.employees.some(e => String(e.branch || '') === String(b._id)));
      const rows = data.employees.filter(e => filter === 'all' ? true : filter === 'none' ? !e.branch : String(e.branch || '') === filter);
      const total = round2(rows.reduce((s, r) => s + r.balance.toCollect, 0));
      const month = round2(rows.reduce((s, r) => s + r.earnedMonth, 0));
      const refresh = () => views.saldo.render(el);
      el.innerHTML = `<div class="zs-saldo">
        <div class="page-head"><div><h1>Saldo zespołu</h1><p>Ile kto zarobił i ile ma do odebrania${data.canEdit ? '. Wypłatę zamykasz w zakładce „Wypłaty”.' : ' (podgląd).'}</p></div>
          ${data.canEdit ? '<div class="page-actions"><button class="btn primary" id="zsAdd"><i class="fa-solid fa-plus"></i> Dopisz do salda</button></div>' : ''}</div>
        ${teams.length > 1 || (teams.length && data.employees.some(e => !e.branch)) ? `<div class="segmented" style="margin-bottom:14px"><button data-steam="all" class="${filter === 'all' ? 'active' : ''}">Wszyscy</button>${teams.map(b => `<button data-steam="${esc(b._id)}" class="${filter === String(b._id) ? 'active' : ''}">${esc(b.name)}</button>`).join('')}${data.employees.some(e => !e.branch) ? `<button data-steam="none" class="${filter === 'none' ? 'active' : ''}">Ekipa główna</button>` : ''}</div>` : ''}
        <div class="zs-grid4">
          <div class="card zs-stat accent"><small>Do wypłaty</small><b>${esc(RM.money(total))}</b><em>${rows.filter(r => r.balance.toCollect).length} ${plural(rows.filter(r => r.balance.toCollect).length, 'osoba', 'osoby', 'osób')}</em></div>
          <div class="card zs-stat"><small>Zarobione w tym miesiącu</small><b>${esc(RM.money(month))}</b><em>${rows.length} ${plural(rows.length, 'osoba', 'osoby', 'osób')}</em></div>
        </div>
        <section class="card pad"><div class="table-wrap"><table class="table zs-table"><thead><tr><th>Osoba</th><th>Zespół</th><th class="r">Ten miesiąc</th><th class="r">Zaliczki</th><th class="r">Do odebrania</th>${data.canEdit ? '<th></th>' : ''}</tr></thead><tbody>
          ${rows.map(e => `<tr><td><span class="zs-person"><span class="avatar sm" style="color:${esc(e.color || 'var(--accent)')}">${esc(RM.initials(e.name))}</span><span><b>${esc(e.name)}</b><small>${esc(RM.ROLE_LABELS[e.systemRole] || e.role || '')}</small></span></span></td>
            <td>${RM.branchBadge(e.branch, { empty: true })}</td>
            <td class="r nowrap">${esc(RM.money(e.earnedMonth))}</td>
            <td class="r nowrap muted">${e.balance.advances ? '−' + esc(RM.money(e.balance.advances)) : '—'}</td>
            <td class="r nowrap"><b class="${e.balance.toCollect ? 'zs-pos' : 'muted'}">${esc(RM.money(e.balance.toCollect))}</b></td>
            ${data.canEdit ? `<td class="r"><button class="btn sm" data-sadd="${esc(e._id)}"><i class="fa-solid fa-plus"></i> Dopisz</button></td>` : ''}</tr>`).join('') || `<tr><td colspan="6" class="muted">Brak osób.</td></tr>`}
        </tbody></table></div></section></div>`;
      $('#zsAdd', el)?.addEventListener('click', () => RM.saldoForm(filter !== 'all' && filter !== 'none' ? { employees: rows.map(r => r._id) } : {}, refresh));
      $$('[data-sadd]', el).forEach(b => b.addEventListener('click', () => RM.saldoForm({ employees: [b.dataset.sadd] }, refresh)));
      $$('[data-steam]', el).forEach(b => b.addEventListener('click', () => { S.ui.zsSaldoTeam = b.dataset.steam; refresh(); }));
    }
  };

  /* ------------------------------------------------------------------ */
  /* Scalone moduły — jedna pozycja w menu, zakładki u góry              */
  /* ------------------------------------------------------------------ */
  const HUBS = [
    { parent: 'finanse', tabs: [['finanse', 'Przegląd'], ['wyniki', 'Wyniki'], ['statystyki', 'Statystyki i podatek'], ['analityka', 'Analityka'], ['naleznosci', 'Należności'], ['dzialy', 'Działy']] },
    { parent: 'oddzialy', tabs: [['oddzialy', 'Zespoły'], ['zespol', 'Pracownicy'], ['saldo', 'Saldo'], ['rozliczenia', 'Wypłaty'], ['czas-pracy', 'Czas pracy']] },
    { parent: 'kalendarz', tabs: [['kalendarz', 'Kalendarz'], ['grafik', 'Grafik zespołów'], ['mapa', 'Mapa dnia']] },
    { parent: 'flota', tabs: [['flota', 'Pojazdy'], ['flota-koszty', 'Koszty floty']] },
    { parent: 'asystent', tabs: [['asystent', 'Asystent'], ['revbot', 'Wyceny AI'], ['automatyzacje', 'Automatyzacje']] },
    { parent: 'hotele', tabs: [['hotele', 'Hotele'], ['partnerzy', 'Partnerzy'], ['deweloperzy', 'Deweloperzy'], ['konta', 'Konta klientów']] },
    { parent: 'strona', tabs: [['strona', 'Strona i cennik'], ['realizacje', 'Realizacje']] }
  ];
  /** trasa → trasa nadrzędna (pozycja w menu) */
  RM.HUB_PARENT = {};
  for (const h of HUBS) for (const [r] of h.tabs) RM.HUB_PARENT[r] = h.parent;

  const SHOW = { saldo: seesSaldo };
  const tabVisible = r => {
    if (!views[r]) return false;
    if (SHOW[r]) return SHOW[r]();
    const nav = (RM.NAV || []).find(n => n.route === r);
    return RM.navVisible ? (nav ? RM.navVisible(nav) : true) : true;
  };

  for (const hub of HUBS) {
    for (const [route] of hub.tabs) {
      const orig = views[route];
      if (!orig) continue;
      views[route] = {
        ...orig,
        render(el, ...rest) {
          // Wewnętrzne ponowne renderowanie widoku (np. po zapisie) trafia od razu do treści zakładki.
          if (el.dataset && el.dataset.hubBody) return orig.render.call(orig, el, ...rest);
          const tabs = hub.tabs.filter(([r]) => tabVisible(r));
          if (tabs.length < 2) return orig.render.call(orig, el, ...rest);
          el.innerHTML = `<nav class="zs-hub" aria-label="Sekcje">${tabs.map(([r, l]) => `<a href="#/${r}" class="${r === route ? 'active' : ''}">${esc(l)}</a>`).join('')}</nav><div class="zs-hub-body" data-hub-body="1"></div>`;
          return orig.render.call(orig, el.querySelector('.zs-hub-body'), ...rest);
        }
      };
    }
  }
})();
