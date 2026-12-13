'use strict';

// RevMi 2027 — Zespoły: saldo, finanse pracownika, tryby rozliczenia (bez bazy).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Z = require('../lib/zespoly');
const team = require('../src/services/zespoly');

const d = s => new Date(s);

test('saldo: zarobki + premie − potrącenia − zaliczki, tylko nierozliczone', () => {
    const entries = [
        { kind: 'pay', amount: 1000, settled: false },
        { kind: 'bonus', amount: 200, settled: false },
        { kind: 'deduction', amount: -50, settled: false },
        { kind: 'advance', amount: 300, settled: false },
        { kind: 'pay', amount: 9999, settled: true }
    ];
    const b = Z.balance(entries);
    assert.equal(b.earned, 1150);
    assert.equal(b.advances, 300);
    assert.equal(b.toCollect, 850);
});

test('saldo: potrącenie zapisane jako dodatnia kwota też się odejmuje (dane sprzed 2027)', () => {
    assert.equal(Z.balance([{ kind: 'pay', amount: 500 }, { kind: 'deduction', amount: 100 }]).toCollect, 400);
});

test('finanse: dziś, tydzień od poniedziałku, miesiąc, poprzedni miesiąc, rok, cały okres', () => {
    const now = d('2027-03-10T12:00:00'); // środa
    const entries = [
        { kind: 'pay', amount: 100, date: d('2027-03-10T08:00:00') },          // dziś
        { kind: 'pay', amount: 200, date: d('2027-03-08T08:00:00') },          // poniedziałek — ten tydzień
        { kind: 'bonus', amount: 50, date: d('2027-03-02T08:00:00') },         // ten miesiąc, poprzedni tydzień
        { kind: 'advance', amount: 1000, date: d('2027-03-10T09:00:00') },     // zaliczka nie jest zarobkiem
        { kind: 'pay', amount: 400, date: d('2027-02-15T08:00:00'), settled: true, settledAt: d('2027-02-28T18:00:00'), settlement: 'RZ-1' },
        { kind: 'pay', amount: 700, date: d('2026-12-20T08:00:00'), settled: true, settledAt: d('2026-12-31T18:00:00'), settlement: 'RZ-0' }
    ];
    const s = Z.financeSummary(entries, now);
    assert.equal(s.today, 100);
    assert.equal(s.week, 300);
    assert.equal(s.month, 350);
    assert.equal(s.prevMonth, 400);
    assert.equal(s.year, 750);
    assert.equal(s.all, 1450);
    assert.equal(s.paidOut, 1100);
    assert.equal(s.balance.toCollect, 350 - 1000);
    assert.equal(s.series.length, 12);
    assert.equal(s.series.at(-1).key, '2027-03');
    assert.equal(s.series.at(-1).earned, 350);
    assert.deepEqual(s.payouts.map(p => [p.settlement, p.paid]), [['RZ-1', 400], ['RZ-0', 700]]);
});

test('tryby rozliczenia: kwota, godziny, akord, dniówki — zawsze z liczb wpisanych ręcznie', () => {
    assert.deepEqual(Z.rowAmount({ mode: 'amount', amount: '350,50' }), { mode: 'amount', amount: 350.5, label: '' });
    assert.deepEqual(Z.rowAmount({ mode: 'hours', qty: '7,5', rate: 32 }), { mode: 'hours', amount: 240, label: '7,5 h × 32 zł' });
    assert.deepEqual(Z.rowAmount({ mode: 'piece', qty: 12, rate: 15 }), { mode: 'piece', amount: 180, label: 'akord 12 szt. × 15 zł' });
    assert.deepEqual(Z.rowAmount({ mode: 'day', qty: 1, rate: 250 }), { mode: 'day', amount: 250, label: '1 dzień × 250 zł' });
    assert.equal(Z.rowAmount({ mode: 'amount', amount: 0 }), null);
    assert.equal(Z.rowAmount({ mode: 'hours', qty: 5 }), null);
});

test('akceptacja: biuro zawsze, lider tylko swój zespół, pracownik nigdy', () => {
    const task = { branch: 'b1' };
    assert.equal(team.canApprove(task, { role: 'admin' }), true);
    assert.equal(team.canApprove(task, { role: 'dispatcher' }), true);
    assert.equal(team.canApprove(task, { role: 'manager', branch: 'b1' }), true);
    assert.equal(team.canApprove(task, { role: 'manager', branch: 'b2' }), false);
    assert.equal(team.canApprove({ branch: null }, { role: 'manager', branch: null }), false);
    assert.equal(team.canApprove(task, { role: 'worker', branch: 'b1' }), false);
    assert.equal(team.canApprove(task, { role: 'accountant' }), false);
});
