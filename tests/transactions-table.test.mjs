import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, tx } from './helpers/app-harness.mjs';

const NOW = new Date('2026-06-15T12:00:00Z');

test('updateTransactionsTable renders a row per transaction with tags and signed amounts', async () => {
    const app = await loadApp({
        transactions: [
            tx({ id: 'exp', description: 'Mercado', amount: 99.9, date: '2026-06-10', bank: 'itau', paymentMethod: 'debit' }),
            tx({ id: 'inc', description: 'Salário', amount: 5000, date: '2026-06-05', type: 'income', category: 'salario', paymentMethod: 'pix', bank: 'nubank' })
        ],
        now: NOW
    });
    try {
        const { window, document } = app;
        const rows = [...document.querySelectorAll('#transactionsBody tr')];

        assert.equal(rows.length, 2);
        assert.equal(document.getElementById('emptyState').style.display, 'none');

        const [expense, income] = rows;
        assert.equal(expense.cells[0].textContent, '10/06/2026');
        assert.equal(expense.querySelector('.transaction-desc').textContent, 'Mercado');
        assert.match(expense.querySelector('.transaction-category').textContent, /Alimentação/);
        assert.equal(expense.querySelector('.bank-tag').textContent, 'Itaú');
        assert.ok(expense.querySelector('.payment-tag').classList.contains('debit'));
        const amountText = row => row.querySelector('.transaction-amount').textContent.trim();
        assert.equal(amountText(expense), `- ${window.formatCurrency(99.9)}`);
        assert.ok(expense.querySelector('.transaction-amount').classList.contains('expense'));

        assert.ok(income.querySelector('.transaction-amount').classList.contains('income'));
        assert.equal(amountText(income), `+ ${window.formatCurrency(5000)}`);
        assert.equal(income.querySelectorAll('.transaction-actions .action-btn').length, 2);
    } finally {
        app.close();
    }
});

test('updateTransactionsTable shows the empty state when nothing matches', async () => {
    const app = await loadApp({ transactions: [tx({ date: '2026-05-01' })], now: NOW });
    try {
        assert.equal(app.document.querySelectorAll('#transactionsBody tr').length, 0);
        assert.equal(app.document.getElementById('emptyState').style.display, 'block');
    } finally {
        app.close();
    }
});

test('setFilter narrows the table and toggles the active payment button', async () => {
    const app = await loadApp({
        transactions: [
            tx({ id: 'credit', paymentMethod: 'credit', bank: 'nubank' }),
            tx({ id: 'pix', paymentMethod: 'pix', bank: 'itau' })
        ],
        now: NOW
    });
    try {
        const { window, document } = app;
        const buttons = [...document.querySelectorAll('.filter-group:first-child .filter-btn')];
        const pixButton = buttons.find(b => b.classList.contains('pix'));

        window.setFilter('type', 'pix', pixButton);

        assert.equal(app.read('filters.type'), 'pix');
        assert.ok(pixButton.classList.contains('active'));
        assert.equal(buttons.filter(b => b.classList.contains('active')).length, 1);
        assert.equal(document.querySelectorAll('#transactionsBody tr').length, 1);

        window.setFilter('bank', 'nubank');
        assert.equal(app.read('filters.bank'), 'nubank');
        assert.equal(document.getElementById('emptyState').style.display, 'block');
    } finally {
        app.close();
    }
});

test('changeMonth moves the period in both directions and refreshes the view', async () => {
    const app = await loadApp({
        transactions: [
            tx({ id: 'jun', date: '2026-06-10', amount: 10, paymentMethod: 'credit' }),
            tx({ id: 'jul', date: '2026-07-10', amount: 70, paymentMethod: 'credit' })
        ],
        now: NOW
    });
    try {
        const { window, document } = app;

        window.changeMonth(1);
        assert.equal(document.getElementById('currentMonth').textContent, 'Julho 2026');
        assert.equal(document.getElementById('totalCredit').textContent, window.formatCurrency(70));

        window.changeMonth(-1);
        assert.equal(document.getElementById('currentMonth').textContent, 'Junho 2026');
        assert.equal(document.getElementById('totalCredit').textContent, window.formatCurrency(10));

        window.changeMonth(-6);
        assert.equal(document.getElementById('currentMonth').textContent, 'Dezembro 2025');
        assert.equal(document.querySelectorAll('#transactionsBody tr').length, 0);
    } finally {
        app.close();
    }
});
