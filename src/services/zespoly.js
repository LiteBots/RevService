'use strict';

/**
 * RevMi 2027 — Zespoły: kto akceptuje zamknięcia i powiadomienia o akceptacji.
 * Akceptują: administrator, dyspozytor oraz lider (rola „manager”) zespołu, do którego należy zlecenie.
 */
const { Employee, Branch } = require('../models');

const isOffice = user => ['admin', 'dispatcher'].includes(user?.role);

/** Czy użytkownik może zaakceptować / odrzucić zamknięcie tego zlecenia. */
function canApprove(task, user) {
    if (!user) return false;
    if (isOffice(user)) return true;
    if (user.role !== 'manager') return false;
    return Boolean(task.branch && user.branch && String(task.branch) === String(user.branch));
}

/** Klucze odbiorców powiadomienia o zleceniu czekającym na akceptację. */
async function approverKeys(task) {
    const or = [{ systemRole: { $in: ['admin', 'dispatcher'] } }];
    if (task.branch) {
        or.push({ systemRole: 'manager', branch: task.branch });
        const b = await Branch.findById(task.branch).select('leader').lean();
        if (b?.leader) or.push({ _id: b.leader });
    }
    const people = await Employee.find({ active: true, $or: or }).select('_id').lean();
    return ['admin', ...people.map(p => String(p._id))];
}

async function notifyApprovalNeeded(task, actor) {
    try {
        const notify = require('./notify');
        return await notify.notify({
            type: 'approval',
            title: 'Zlecenie do akceptacji',
            body: `${task.number || ''} ${task.name} · zamknął(a): ${actor?.name || 'ekipa'}`.trim(),
            url: '/revmi/#/akceptacje',
            task,
            recipients: await approverKeys(task),
            exclude: [actor?.employeeId]
        });
    } catch (error) {
        console.error('[RevMi] Powiadomienie o akceptacji:', error.message);
        return null;
    }
}

async function notifyDecision(task, approved, actor, note) {
    try {
        const notify = require('./notify');
        const workers = (task.workers || []).map(w => w.employee && String(w.employee)).filter(Boolean);
        if (!workers.length) return null;
        return await notify.notify({
            type: 'approval',
            title: approved ? 'Zlecenie zaakceptowane' : 'Zlecenie do poprawy',
            body: `${task.number || ''} ${task.name}${note ? ' · ' + note : ''}`.trim(),
            url: `/revmi/#/zlecenia/${task._id}`,
            task,
            recipients: workers,
            exclude: [actor?.employeeId]
        });
    } catch (error) {
        console.error('[RevMi] Powiadomienie o decyzji:', error.message);
        return null;
    }
}

module.exports = { canApprove, approverKeys, notifyApprovalNeeded, notifyDecision, isOffice };
