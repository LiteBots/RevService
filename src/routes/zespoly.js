'use strict';

/**
 * RevMi 2027 — Zespoły (/api/zespoly/*, po zalogowaniu):
 * - moje finanse (pracownik): zarobione dziś / tydzień / miesiąc / rok / cały okres, do odebrania, wypłaty,
 * - saldo zespołu: podgląd (administrator, księgowa, lider — swój zespół) i dopisywanie kwot (administrator, księgowa),
 * - akceptacja zamkniętych zleceń (administrator, dyspozytor, lider zespołu),
 * - taski — zadania wewnętrzne dla osoby albo całego zespołu.
 */
const express = require('express');
const { Task, Employee, Branch, PayEntry, TaskMedia } = require('../models');
const { TeamTodo, TODO_PRIORITIES } = require('../models-zespoly');
const Z = require('../../lib/zespoly');
const roles = require('../../lib/v11-input');
const scope = require('../services/scope');
const team = require('../services/zespoly');
const { validateId } = require('../middleware/auth');
const { asyncRoute, httpError, isObjectId, money } = require('../utils');
const { recordActivity } = require('../services/activity');

const router = express.Router();
const text = (v, max) => String(v ?? '').trim().slice(0, max);
const selfId = req => scope.selfId(req.user);
const canPayroll = req => req.user?.role === 'admin' || roles.can(req.user?.role, 'payroll', 'POST');
const canSeePayroll = req => req.user?.role === 'admin' || roles.can(req.user?.role, 'payroll', 'GET');
const isLeader = req => req.user?.role === 'manager';
/** Administrator, dyspozytor, lider — zarządzają taskami. */
const canManageTodos = req => ['admin', 'dispatcher', 'manager'].includes(req.user?.role);

/* ------------------------------------------------------------------ */
/* Moje finanse                                                        */
/* ------------------------------------------------------------------ */

router.get('/zespoly/me/finanse', asyncRoute(async (req, res) => {
    const id = selfId(req);
    if (!id) throw httpError(400, 'To konto nie jest powiązane z pracownikiem — dopisz się w Zespole.');
    const [employee, entries] = await Promise.all([
        Employee.findById(id).select('name branch role color').lean(),
        PayEntry.find({ employee: id }).sort({ date: -1 }).limit(2000).lean()
    ]);
    if (!employee) throw httpError(404, 'Nie znaleziono pracownika');
    const branch = employee.branch ? await Branch.findById(employee.branch).select('name color').lean() : null;
    res.json({
        name: employee.name,
        branch,
        summary: Z.financeSummary(entries, new Date()),
        entries: entries.slice(0, 300).map(p => ({
            _id: p._id, kind: p.kind, amount: p.amount, description: p.description, taskNumber: p.taskNumber, task: p.task,
            date: p.date, settled: p.settled, settledAt: p.settledAt, settlement: p.settlement
        }))
    });
}));

/* ------------------------------------------------------------------ */
/* Saldo zespołu                                                       */
/* ------------------------------------------------------------------ */

router.get('/zespoly/saldo', asyncRoute(async (req, res) => {
    const leader = isLeader(req);
    if (!canSeePayroll(req) && !leader) throw httpError(403, 'Brak dostępu do salda zespołu');
    const filter = { active: true };
    if (!canSeePayroll(req)) filter.branch = req.user.branch || null;
    const employees = await Employee.find(filter).select('name role branch color isOwner systemRole').sort({ isOwner: -1, name: 1 }).lean();
    const ids = employees.map(e => e._id);
    const monthFrom = Z.ranges(new Date()).month.from;
    const [open, month, branches] = await Promise.all([
        PayEntry.find({ employee: { $in: ids }, settled: false }).sort({ date: -1 }).lean(),
        PayEntry.find({ employee: { $in: ids }, date: { $gte: monthFrom } }).select('employee kind amount').lean(),
        Branch.find({ active: true }).select('name color leader').sort({ order: 1, name: 1 }).lean()
    ]);
    const of = (list, e) => list.filter(p => String(p.employee) === String(e._id));
    const rows = employees.map(e => {
        const mine = of(open, e);
        return { ...e, balance: Z.balance(mine), earnedMonth: Z.sumEarned(of(month, e)), open: mine.slice(0, 50) };
    });
    res.json({
        canEdit: canPayroll(req),
        employees: rows,
        branches,
        total: Z.round2(rows.reduce((s, r) => s + r.balance.toCollect, 0)),
        earnedMonth: Z.round2(rows.reduce((s, r) => s + r.earnedMonth, 0))
    });
}));

/**
 * Dopisz do salda — jedna lub wiele osób naraz.
 * rows: [{ employee, mode: amount|hours|piece|day, amount, qty, rate }], kind, description, task, date.
 * Kwoty zawsze wpisuje człowiek (godziny × stawka, akord, dniówka albo konkretna kwota).
 */
async function addRows(req, { rows, kind, description, taskId, date }) {
    const k = Z.KINDS.includes(kind) ? kind : 'pay';
    const task = taskId && isObjectId(taskId) ? await Task.findById(taskId).select('number name').lean() : null;
    const when = date ? new Date(date) : new Date();
    if (Number.isNaN(when.getTime())) throw httpError(400, 'Nieprawidłowa data');
    const list = (Array.isArray(rows) ? rows : []).slice(0, 60);
    const ids = list.map(r => r?.employee).filter(isObjectId);
    const people = await Employee.find({ _id: { $in: ids } }).select('name branch').lean();
    const created = [];
    for (const row of list) {
        const e = people.find(p => String(p._id) === String(row?.employee));
        if (!e) continue;
        const calc = Z.rowAmount(row);
        if (!calc) continue;
        if (calc.amount > 1_000_000) throw httpError(400, 'Kwota jest za duża');
        const base = text(row.description ?? description, 240) || (task ? `${task.number}: ${task.name}` : Z.KIND_LABELS[k]);
        created.push({
            employee: e._id, employeeName: e.name, branch: e.branch || null, kind: k,
            amount: k === 'deduction' ? -calc.amount : calc.amount,
            description: [base, calc.label].filter(Boolean).join(' · ').slice(0, 300),
            task: task?._id || null, taskNumber: task?.number || '', date: when, createdBy: req.user.name
        });
    }
    if (!created.length) throw httpError(400, 'Wybierz osoby i wpisz kwotę (albo ilość i stawkę).');
    const saved = await PayEntry.insertMany(created);
    const total = Z.round2(created.reduce((s, c) => s + Math.abs(c.amount), 0));
    await recordActivity('payroll_added', `${Z.KIND_LABELS[k]}: ${created.length} ${created.length === 1 ? 'osoba' : 'os.'}, razem ${money(total)}${task ? ' · ' + task.number : ''}`, 'PayEntry', saved[0]._id, req.user.name);
    return saved;
}

router.post('/zespoly/saldo', asyncRoute(async (req, res) => {
    if (!canPayroll(req)) throw httpError(403, 'Dopisywać do salda może administrator albo księgowa');
    const b = req.body || {};
    const saved = await addRows(req, { rows: b.rows, kind: b.kind, description: b.description, taskId: b.task, date: b.date });
    res.status(201).json({ success: true, created: saved.length });
}));

/* ------------------------------------------------------------------ */
/* Akceptacja zamknięć                                                 */
/* ------------------------------------------------------------------ */

router.get('/zespoly/akceptacje', asyncRoute(async (req, res) => {
    if (!team.isOffice(req.user) && !isLeader(req)) throw httpError(403, 'Brak dostępu');
    const filter = { status: 'completed', 'approval.state': 'pending' };
    if (isLeader(req)) filter.branch = req.user.branch || null;
    const tasks = await Task.find(filter).sort({ 'approval.requestedAt': 1 }).limit(200)
        .select('number name type branch workers dateStart completedAt approval costs hoursWorked cashCollected cashMethod completionNote price finalPrice clientName address')
        .lean();
    const media = await TaskMedia.aggregate([
        { $match: { task: { $in: tasks.map(t => t._id) } } },
        { $group: { _id: { task: '$task', kind: '$kind' }, n: { $sum: 1 }, ids: { $push: '$_id' } } }
    ]);
    const out = tasks.map(t => {
        const mine = media.filter(m => String(m._id.task) === String(t._id));
        const count = k => mine.find(m => m._id.kind === k)?.n || 0;
        return {
            ...t,
            mediaCount: { before: count('before'), after: count('after'), other: count('other') },
            mediaIds: mine.flatMap(m => m.ids.map(id => ({ id, kind: m._id.kind }))).slice(0, 12)
        };
    });
    res.json({ tasks: out, canPay: canPayroll(req) });
}));

router.post('/zespoly/akceptacje/:id', validateId, asyncRoute(async (req, res) => {
    const task = await Task.findById(req.params.id);
    if (!task) throw httpError(404, 'Nie znaleziono zlecenia');
    if (!team.canApprove(task, req.user)) throw httpError(403, 'Nie możesz akceptować zleceń tego zespołu');
    if (task.status !== 'completed' || task.approval?.state !== 'pending') throw httpError(400, 'To zlecenie nie czeka na akceptację');
    const b = req.body || {};
    const decision = b.decision === 'reject' ? 'reject' : 'approve';
    const note = text(b.note, 500);
    if (decision === 'reject' && note.length < 3) throw httpError(400, 'Napisz ekipie, co trzeba poprawić.');
    const payRows = decision === 'approve' && Array.isArray(b.rows) ? b.rows.filter(r => Z.rowAmount(r)) : [];
    if (payRows.length && !canPayroll(req)) throw httpError(403, 'Dopisywać do salda może tylko administrator albo księgowa — zaakceptuj bez kwot.');
    const now = new Date();
    const prev = task.approval?.toObject ? task.approval.toObject() : (task.approval || {});
    task.approval = { ...prev, state: decision === 'approve' ? 'approved' : 'rejected', decidedBy: req.user.name, decidedAt: now, note };
    if (decision === 'reject') {
        // Wraca do realizacji — ekipa poprawia (np. dosyła zdjęcia) i zamyka ponownie.
        task.status = 'progress';
        task.completed = false;
        task.completedAt = null;
    }
    await task.save();
    let paid = 0;
    if (payRows.length) {
        paid = (await addRows(req, { rows: payRows, kind: 'pay', description: '', taskId: task._id, date: task.completedAt || now })).length;
    }
    await recordActivity('task_approval', `${task.number}: ${decision === 'approve' ? 'zaakceptowano zamknięcie' : 'odrzucono zamknięcie — ' + note}${paid ? ` · dopisano do salda ${paid} os.` : ''}`, 'Task', task._id, req.user.name);
    void team.notifyDecision(task.toObject(), decision === 'approve', req.user, note);
    res.json({ success: true, task, paid });
}));

/* ------------------------------------------------------------------ */
/* Taski (zadania wewnętrzne)                                          */
/* ------------------------------------------------------------------ */

/** Co widzi użytkownik: biuro — wszystko; lider — swój zespół; pracownik — swoje i ogólne swojego zespołu. */
function todoFilter(req) {
    const role = req.user?.role;
    if (['admin', 'dispatcher', 'accountant'].includes(role)) return {};
    const branch = req.user.branch || null;
    if (role === 'manager') return { $or: [{ branch }, { assignee: selfId(req) }] };
    const me = selfId(req);
    return { $or: [{ assignee: me }, { assignee: null, branch }] };
}

function canTouchTodo(todo, req) {
    const role = req.user?.role;
    if (['admin', 'dispatcher'].includes(role)) return true;
    if (role === 'manager' && String(todo.branch || '') === String(req.user.branch || '')) return true;
    const me = selfId(req);
    return (me && String(todo.assignee || '') === me) || (!todo.assignee && String(todo.branch || '') === String(req.user.branch || ''));
}

async function todoPayload(body, req) {
    const data = {};
    if (body.title !== undefined) data.title = text(body.title, 200);
    if (body.notes !== undefined) data.notes = text(body.notes, 2000);
    if (body.priority !== undefined) data.priority = TODO_PRIORITIES.includes(body.priority) ? body.priority : 'normal';
    if (body.dueAt !== undefined) {
        const d = body.dueAt ? new Date(body.dueAt) : null;
        if (d && Number.isNaN(d.getTime())) throw httpError(400, 'Nieprawidłowy termin');
        data.dueAt = d;
    }
    if (body.assignee !== undefined) {
        const e = isObjectId(body.assignee) ? await Employee.findById(body.assignee).select('name branch').lean() : null;
        data.assignee = e?._id || null;
        data.assigneeName = e?.name || '';
        if (e && body.branch === undefined) data.branch = e.branch || null;
    }
    if (body.branch !== undefined) data.branch = isObjectId(body.branch) ? body.branch : null;
    if (body.task !== undefined) {
        const t = isObjectId(body.task) ? await Task.findById(body.task).select('number').lean() : null;
        data.task = t?._id || null;
        data.taskNumber = t?.number || '';
    }
    // Lider tworzy taski tylko w swoim zespole.
    if (req.user.role === 'manager' && data.branch !== undefined && String(data.branch || '') !== String(req.user.branch || '')) {
        throw httpError(403, 'Lider może dodawać taski tylko swojemu zespołowi');
    }
    return data;
}

router.get('/zespoly/taski', asyncRoute(async (req, res) => {
    const filter = todoFilter(req);
    const done = req.query.done === '1';
    const q = { ...filter, done };
    const todos = await TeamTodo.find(q).sort(done ? { doneAt: -1 } : { dueAt: 1, createdAt: -1 }).limit(done ? 100 : 300).lean();
    res.json({ todos, canManage: canManageTodos(req) });
}));

router.post('/zespoly/taski', asyncRoute(async (req, res) => {
    const body = req.body || {};
    const data = await todoPayload(body, req);
    if (!data.title) throw httpError(400, 'Wpisz, co jest do zrobienia');
    if (!canManageTodos(req)) {
        // Pracownik może dodać task tylko sobie (przypomnienie).
        const me = selfId(req);
        if (!me) throw httpError(403, 'Brak dostępu');
        const e = await Employee.findById(me).select('name branch').lean();
        Object.assign(data, { assignee: me, assigneeName: e?.name || req.user.name, branch: e?.branch || null });
    } else if (req.user.role === 'manager' && data.branch === undefined) {
        data.branch = req.user.branch || null;
    }
    const todo = await TeamTodo.create({ ...data, createdBy: req.user.name, createdByKey: selfId(req) || 'admin' });
    if (todo.assignee && String(todo.assignee) !== String(selfId(req))) {
        void require('../services/notify').notify({
            type: 'todo', title: 'Nowy task', body: todo.title + (todo.dueAt ? ` · do ${todo.dueAt.toLocaleDateString('pl-PL', { timeZone: process.env.TZ })}` : ''),
            url: '/revmi/#/taski', recipients: [String(todo.assignee)], exclude: [req.user.employeeId]
        });
    }
    res.status(201).json({ success: true, todo });
}));

router.patch('/zespoly/taski/:id', validateId, asyncRoute(async (req, res) => {
    const todo = await TeamTodo.findById(req.params.id);
    if (!todo) throw httpError(404, 'Nie znaleziono taska');
    if (!canTouchTodo(todo, req)) throw httpError(403, 'To nie Twój task');
    const body = req.body || {};
    if (body.done !== undefined) {
        todo.done = Boolean(body.done);
        todo.doneAt = todo.done ? new Date() : null;
        todo.doneBy = todo.done ? req.user.name : '';
    }
    const editKeys = ['title', 'notes', 'priority', 'dueAt', 'assignee', 'branch', 'task'];
    if (editKeys.some(k => body[k] !== undefined)) {
        if (!canManageTodos(req) && String(todo.createdByKey) !== String(selfId(req))) throw httpError(403, 'Edytować może osoba, która dodała task, albo lider / biuro');
        const data = await todoPayload(body, req);
        if (data.title === '') throw httpError(400, 'Wpisz, co jest do zrobienia');
        if (!canManageTodos(req)) { delete data.assignee; delete data.assigneeName; delete data.branch; }
        Object.assign(todo, data);
    }
    await todo.save();
    res.json({ success: true, todo });
}));

router.delete('/zespoly/taski/:id', validateId, asyncRoute(async (req, res) => {
    const todo = await TeamTodo.findById(req.params.id);
    if (!todo) throw httpError(404, 'Nie znaleziono taska');
    if (!canManageTodos(req) && String(todo.createdByKey) !== String(selfId(req))) throw httpError(403, 'Usunąć może osoba, która dodała task, albo lider / biuro');
    if (req.user.role === 'manager' && String(todo.branch || '') !== String(req.user.branch || '') && String(todo.createdByKey) !== String(selfId(req))) throw httpError(403, 'To task innego zespołu');
    await todo.deleteOne();
    res.json({ success: true });
}));

/* ------------------------------------------------------------------ */
/* Liczniki do menu                                                    */
/* ------------------------------------------------------------------ */

router.get('/zespoly/liczniki', asyncRoute(async (req, res) => {
    const out = { approvals: 0, todos: 0 };
    if (team.isOffice(req.user) || isLeader(req)) {
        const f = { status: 'completed', 'approval.state': 'pending' };
        if (isLeader(req)) f.branch = req.user.branch || null;
        out.approvals = await Task.countDocuments(f);
    }
    out.todos = await TeamTodo.countDocuments({ ...todoFilter(req), done: false });
    res.json(out);
}));

module.exports = router;
