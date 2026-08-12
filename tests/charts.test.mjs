import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, tx } from './helpers/app-harness.mjs';

const NOW = new Date('2026-06-15T12:00:00Z');

test('updatePaymentChart scales bars against the largest payment method', async () => {
    const app = await loadApp({
        transactions: [
            tx({ amount: 200, paymentMethod: 'credit' }),
            tx({ amount: 100, paymentMethod: 'debit' }),
            tx({ amount: 50, paymentMethod: 'pix' }),
            tx({ amount: 900, paymentMethod: 'credit', type: 'income', category: 'salario' })
        ],
        now: NOW
    });
    try {
        const { window, document } = app;
        const bars = [...document.querySelectorAll('#paymentChart .bar-item')];

        assert.equal(bars.length, 3);
        assert.deepEqual(bars.map(b => b.querySelector('.bar-fill').style.width), ['100%', '50%', '25%']);
        assert.deepEqual(bars.map(b => b.querySelector('.bar-value').textContent), [
            window.formatCurrency(200),
            window.formatCurrency(100),
            window.formatCurrency(50)
        ]);
    } finally {
        app.close();
    }
});

test('updatePaymentChart renders zeroed bars when there are no expenses', async () => {
    const app = await loadApp({ transactions: [], now: NOW });
    try {
        const bars = [...app.document.querySelectorAll('#paymentChart .bar-fill')];
        assert.deepEqual(bars.map(b => b.style.width), ['0%', '0%', '0%']);
    } finally {
        app.close();
    }
});

test('updateCategoryChart builds the donut gradient and a top-5 legend', async () => {
    const amounts = { moradia: 600, alimentacao: 500, transporte: 400, lazer: 300, saude: 200, educacao: 100 };
    const app = await loadApp({
        transactions: Object.entries(amounts).map(([category, amount]) => tx({ category, amount })),
        now: NOW
    });
    try {
        const { window, document } = app;
        const total = Object.values(amounts).reduce((a, b) => a + b, 0);

        assert.equal(document.getElementById('donutTotal').textContent, window.formatCurrency(total));

        const gradient = document.getElementById('categoryDonut').style.background;
        assert.match(gradient, /^conic-gradient\(/);
        assert.equal(gradient.split(',').length, Object.keys(amounts).length);
        assert.match(gradient, new RegExp(`${app.read('CATEGORIES.moradia.color')} 0% ${(600 / total) * 100}%`));

        const legend = [...document.querySelectorAll('#categoryLegend .legend-item')];
        assert.equal(legend.length, 5);
        assert.match(legend[0].textContent, /Moradia/);
        assert.match(legend[4].textContent, /Saúde/);
        assert.doesNotMatch(document.getElementById('categoryLegend').textContent, /Educação/);
    } finally {
        app.close();
    }
});

test('updateCategoryChart resets the donut when the month has no expenses', async () => {
    const app = await loadApp({
        transactions: [tx({ amount: 800, type: 'income', category: 'salario' })],
        now: NOW
    });
    try {
        const { window, document } = app;
        assert.equal(document.getElementById('donutTotal').textContent, window.formatCurrency(0));
        assert.equal(document.getElementById('categoryDonut').style.background, 'rgba(255, 255, 255, 0.1)');
        assert.equal(document.getElementById('categoryLegend').innerHTML, '');
    } finally {
        app.close();
    }
});

test('updateCategoryChart labels unknown categories with the raw key', async () => {
    const app = await loadApp({
        transactions: [tx({ category: 'pets', amount: 75 })],
        now: NOW
    });
    try {
        const legend = app.document.querySelector('#categoryLegend .legend-item');
        assert.match(legend.textContent, /pets/);
        assert.equal(legend.querySelector('.legend-dot').style.background, 'rgb(102, 102, 102)');
    } finally {
        app.close();
    }
});
