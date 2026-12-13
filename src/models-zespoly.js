'use strict';

/**
 * RevMi 2027 — Zespoły: zadania wewnętrzne (taski) dla osoby albo całego zespołu.
 * Np. „umyć busa”, „odebrać fakturę z hurtowni”, „sprawdzić pasy transportowe”.
 */
const mongoose = require('mongoose');

const { Schema } = mongoose;
const { ObjectId } = Schema.Types;
const model = (name, schema) => mongoose.models[name] || mongoose.model(name, schema);
const str = (max, extra = {}) => ({ type: String, trim: true, maxlength: max, default: '', ...extra });

const TODO_PRIORITIES = ['low', 'normal', 'high'];

const TeamTodoSchema = new Schema(
    {
        title: { type: String, required: true, trim: true, maxlength: 200 },
        notes: str(2000),
        // null = ekipa główna (bez zespołu); assignee null = dla całego zespołu
        branch: { type: ObjectId, ref: 'Branch', default: null, index: true },
        assignee: { type: ObjectId, ref: 'Employee', default: null, index: true },
        assigneeName: str(140),
        task: { type: ObjectId, ref: 'Task', default: null },
        taskNumber: str(40),
        dueAt: { type: Date, default: null, index: true },
        priority: { type: String, enum: TODO_PRIORITIES, default: 'normal' },
        done: { type: Boolean, default: false, index: true },
        doneAt: { type: Date, default: null },
        doneBy: str(140),
        createdBy: str(140),
        createdByKey: str(40)
    },
    { timestamps: true }
);
TeamTodoSchema.index({ done: 1, dueAt: 1 });

module.exports = { TeamTodo: model('TeamTodo', TeamTodoSchema), TODO_PRIORITIES };
