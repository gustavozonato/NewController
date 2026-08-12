import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, tx } from './helpers/app-harness.mjs';

const norm = value => value.replace(/\u00a0/g, ' ');

test('formatCurrency renders values in pt-BR / BRL', async () => {
    const app = await loadApp();
    try {
        assert.equal(norm(app.window.formatCurrency(0)), 'R$ 0,00');
        assert.equal(norm(app.window.formatCurrency(1234.5)), 'R$ 1.234,50');
        assert.equal(norm(app.window.formatCurrency(0.005)), 'R$ 0,01');
        assert.equal(norm(app.window.formatCurrency(-99.9)), '-R$ 99,90');
    } finally {
        app.close();
    }
});

test('formatDate renders ISO dates as dd/mm/yyyy without timezone drift', async () => {
    const app = await loadApp();
    try {
        assert.equal(app.window.formatDate('2026-06-01'), '01/06/2026');
        assert.equal(app.window.formatDate('2026-12-31'), '31/12/2026');
        assert.equal(app.window.formatDate('2024-02-29'), '29/02/2024');
    } finally {
        app.close();
    }
});

test('generateId returns unique non-empty ids', async () => {
    const app = await loadApp();
    try {
        const ids = new Set(Array.from({ length: 500 }, () => app.window.generateId()));
        assert.equal(ids.size, 500);
        for (const id of ids) assert.match(id, /^[a-z0-9]+$/);
    } finally {
        app.close();
    }
});

test('getMonthTransactions keeps only the selected month', async () => {
    const app = await loadApp({
        transactions: [
            tx({ id: 'may', date: '2026-05-31' }),
            tx({ id: 'jun-first', date: '2026-06-01' }),
            tx({ id: 'jun-last', date: '2026-06-30' }),
            tx({ id: 'jul', date: '2026-07-01' })
        ],
        now: new Date('2026-06-15T12:00:00Z')
    });
    try {
        assert.deepEqual(app.read('getMonthTransactions().map(t => t.id)'), ['jun-first', 'jun-last']);
    } finally {
        app.close();
    }
});

test('getFilteredTransactions applies payment/bank filters and sorts by date descending', async () => {
    const app = await loadApp({
        transactions: [
            tx({ id: 'a', date: '2026-06-02', paymentMethod: 'credit', bank: 'nubank' }),
            tx({ id: 'b', date: '2026-06-20', paymentMethod: 'pix', bank: 'nubank' }),
            tx({ id: 'c', date: '2026-06-10', paymentMethod: 'credit', bank: 'itau' }),
            tx({ id: 'd', date: '2026-05-10', paymentMethod: 'credit', bank: 'nubank' })
        ],
        now: new Date('2026-06-15T12:00:00Z')
    });
    try {
        const ids = () => app.read('getFilteredTransactions().map(t => t.id)');
        assert.deepEqual(ids(), ['b', 'c', 'a']);

        app.run("filters.type = 'credit'");
        assert.deepEqual(ids(), ['c', 'a']);

        app.run("filters.bank = 'nubank'");
        assert.deepEqual(ids(), ['a']);

        app.run("filters.type = 'pix'");
        assert.deepEqual(ids(), ['b']);

        app.run("filters.bank = 'bradesco'");
        assert.deepEqual(ids(), []);
    } finally {
        app.close();
    }
});
