import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, tx, storedTransactions } from './helpers/app-harness.mjs';

test('loadTransactions reads persisted transactions', async () => {
    const seeded = [tx({ id: 'one' }), tx({ id: 'two' })];
    const app = await loadApp({ transactions: seeded, now: new Date('2026-06-15T12:00:00Z') });
    try {
        app.run('transactions = []; loadTransactions();');
        assert.deepEqual(app.read('transactions'), seeded);
    } finally {
        app.close();
    }
});

test('loadTransactions falls back to an empty list when storage is empty', async () => {
    const app = await loadApp({ transactions: [tx()] });
    try {
        app.window.localStorage.removeItem('fincontrol_transactions');
        app.run('loadTransactions()');
        assert.deepEqual(app.read('transactions'), []);
    } finally {
        app.close();
    }
});

test('saveTransactions round-trips the in-memory state through localStorage', async () => {
    const app = await loadApp({ transactions: [] });
    try {
        app.run(`transactions = ${JSON.stringify([tx({ id: 'x', amount: 12.34 })])}; saveTransactions();`);

        assert.deepEqual(storedTransactions(app.window), app.read('transactions'));
        assert.equal(storedTransactions(app.window)[0].amount, 12.34);
    } finally {
        app.close();
    }
});

test('sample data is seeded once on first visit and reused afterwards', async () => {
    const first = await loadApp({ transactions: null, now: new Date('2026-06-15T12:00:00Z') });
    let seeded;
    try {
        seeded = storedTransactions(first.window);
        assert.equal(seeded.length, 10);
        for (const t of seeded) assert.match(t.id, /^[a-z0-9]+$/);
        assert.equal(first.document.querySelectorAll('#transactionsBody tr').length, 10);
    } finally {
        first.close();
    }

    const second = await loadApp({ transactions: seeded });
    try {
        assert.deepEqual(storedTransactions(second.window), seeded);
    } finally {
        second.close();
    }
});
