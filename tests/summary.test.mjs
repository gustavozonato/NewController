import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, tx } from './helpers/app-harness.mjs';

const NOW = new Date('2026-06-15T12:00:00Z');

test('updateSummaryCards totals expenses per payment method and ignores income', async () => {
    const app = await loadApp({
        transactions: [
            tx({ amount: 100, paymentMethod: 'credit' }),
            tx({ amount: 50, paymentMethod: 'credit' }),
            tx({ amount: 25, paymentMethod: 'debit' }),
            tx({ amount: 10, paymentMethod: 'pix' }),
            tx({ amount: 1000, paymentMethod: 'pix', type: 'income', category: 'salario' }),
            tx({ amount: 999, paymentMethod: 'credit', date: '2026-05-01' })
        ],
        now: NOW
    });
    try {
        const { window, document } = app;
        const money = window.formatCurrency;

        assert.equal(document.getElementById('totalCredit').textContent, money(150));
        assert.equal(document.getElementById('totalDebit').textContent, money(25));
        assert.equal(document.getElementById('totalPix').textContent, money(10));

        const balance = document.getElementById('totalBalance');
        assert.equal(balance.textContent, money(1000 - 185));
        assert.equal(balance.className, 'card-value positive');
    } finally {
        app.close();
    }
});

test('updateSummaryCards marks a negative balance and accepts string amounts', async () => {
    const app = await loadApp({
        transactions: [
            tx({ amount: '300.50', paymentMethod: 'debit' }),
            tx({ amount: '100', paymentMethod: 'pix', type: 'income', category: 'salario' })
        ],
        now: NOW
    });
    try {
        const { window, document } = app;
        const balance = document.getElementById('totalBalance');

        assert.equal(document.getElementById('totalDebit').textContent, window.formatCurrency(300.5));
        assert.equal(balance.textContent, window.formatCurrency(-200.5));
        assert.equal(balance.className, 'card-value negative');
    } finally {
        app.close();
    }
});

test('updateBankSummary renders an empty state when the month has no expenses', async () => {
    const app = await loadApp({
        transactions: [tx({ amount: 500, type: 'income', category: 'salario' })],
        now: NOW
    });
    try {
        const summary = app.document.getElementById('bankSummary');
        assert.equal(summary.querySelectorAll('.bank-card').length, 0);
        assert.match(summary.textContent, /Nenhum gasto registrado neste mês/);
    } finally {
        app.close();
    }
});

test('updateBankSummary groups expenses per bank, sorted by total descending', async () => {
    const app = await loadApp({
        transactions: [
            tx({ bank: 'nubank', amount: 100, paymentMethod: 'credit' }),
            tx({ bank: 'nubank', amount: 20, paymentMethod: 'pix' }),
            tx({ bank: 'itau', amount: 500, paymentMethod: 'debit' }),
            tx({ bank: 'itau', amount: 1000, type: 'income', category: 'salario' })
        ],
        now: NOW
    });
    try {
        const { window, document } = app;
        const cards = [...document.querySelectorAll('#bankSummary .bank-card')];

        assert.deepEqual(cards.map(c => c.querySelector('.bank-card-name').textContent), ['Itaú', 'Nubank']);
        assert.deepEqual(cards.map(c => c.querySelector('.bank-card-total').textContent), [
            window.formatCurrency(500),
            window.formatCurrency(120)
        ]);

        const nubankBreakdown = cards[1].querySelector('.bank-card-breakdown').textContent;
        assert.match(nubankBreakdown, /💳/);
        assert.match(nubankBreakdown, /⚡/);
        assert.doesNotMatch(nubankBreakdown, /🏦/);
        assert.ok(cards[0].classList.contains('itau'));
    } finally {
        app.close();
    }
});

test('updateBankSummary falls back to the raw key for unknown banks', async () => {
    const app = await loadApp({
        transactions: [tx({ bank: 'banco-novo', amount: 42, paymentMethod: 'pix' })],
        now: NOW
    });
    try {
        const card = app.document.querySelector('#bankSummary .bank-card');
        assert.equal(card.querySelector('.bank-card-name').textContent, 'banco-novo');
        assert.equal(card.querySelector('.bank-tag').textContent, 'BANCO-NOVO');
    } finally {
        app.close();
    }
});
