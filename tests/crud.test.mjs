import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, tx, storedTransactions, blobText } from './helpers/app-harness.mjs';

const NOW = new Date('2026-06-15T12:00:00Z');

function fillForm(document, { description, amount, date, category, type, paymentMethod, bank }) {
    document.getElementById('description').value = description;
    document.getElementById('amount').value = String(amount);
    document.getElementById('date').value = date;
    document.getElementById('category').value = category;
    document.querySelector(`input[name="transactionType"][value="${type}"]`).checked = true;
    document.querySelector(`input[name="paymentMethod"][value="${paymentMethod}"]`).checked = true;
    document.querySelector(`input[name="bank"][value="${bank}"]`).checked = true;
}

const submit = window => window.saveTransaction({ preventDefault() {} });

test('saveTransaction persists a new transaction and refreshes the dashboard', async () => {
    const app = await loadApp({ transactions: [], now: NOW });
    try {
        const { window, document } = app;
        window.openModal();
        fillForm(document, {
            description: 'Padaria',
            amount: '15.75',
            date: '2026-06-12',
            category: 'alimentacao',
            type: 'expense',
            paymentMethod: 'debit',
            bank: 'inter'
        });

        submit(window);

        const stateAfterSave = app.read('transactions');
        assert.equal(stateAfterSave.length, 1);
        const saved = stateAfterSave[0];
        assert.deepEqual(
            { ...saved, id: undefined },
            {
                id: undefined,
                description: 'Padaria',
                amount: 15.75,
                date: '2026-06-12',
                category: 'alimentacao',
                type: 'expense',
                paymentMethod: 'debit',
                bank: 'inter'
            }
        );
        assert.deepEqual(storedTransactions(window), stateAfterSave);
        assert.equal(document.getElementById('totalDebit').textContent, window.formatCurrency(15.75));
        assert.equal(document.querySelectorAll('#transactionsBody tr').length, 1);
        assert.ok(!document.getElementById('transactionModal').classList.contains('active'));
        assert.match(document.getElementById('toastContainer').textContent, /adicionada/);
    } finally {
        app.close();
    }
});

test('openModal prefills the form when editing and resets it for a new entry', async () => {
    const existing = tx({
        id: 'edit-me',
        description: 'Netflix',
        amount: 55.9,
        date: '2026-06-08',
        category: 'lazer',
        paymentMethod: 'pix',
        bank: 'c6'
    });
    const app = await loadApp({ transactions: [existing], now: NOW });
    try {
        const { window, document } = app;

        window.editTransaction('edit-me');

        assert.ok(document.getElementById('transactionModal').classList.contains('active'));
        assert.equal(document.getElementById('modalTitle').textContent, 'Editar Transação');
        assert.equal(document.getElementById('transactionId').value, 'edit-me');
        assert.equal(document.getElementById('description').value, 'Netflix');
        assert.equal(document.getElementById('amount').value, '55.9');
        assert.equal(document.getElementById('date').value, '2026-06-08');
        assert.equal(document.getElementById('category').value, 'lazer');
        assert.equal(document.querySelector('input[name="paymentMethod"]:checked').value, 'pix');
        assert.equal(document.querySelector('input[name="bank"]:checked').value, 'c6');

        window.openModal();

        assert.equal(document.getElementById('modalTitle').textContent, 'Nova Transação');
        assert.equal(document.getElementById('transactionId').value, '');
        assert.equal(document.getElementById('description').value, '');
        assert.equal(document.getElementById('date').value, '2026-06-15');
        assert.equal(document.querySelector('input[name="paymentMethod"]:checked').value, 'credit');
    } finally {
        app.close();
    }
});

test('saveTransaction updates the edited transaction in place', async () => {
    const app = await loadApp({
        transactions: [tx({ id: 'keep' }), tx({ id: 'edit-me', description: 'Antigo', amount: 10 })],
        now: NOW
    });
    try {
        const { window, document } = app;
        window.editTransaction('edit-me');
        fillForm(document, {
            description: 'Novo',
            amount: '250',
            date: '2026-06-09',
            category: 'compras',
            type: 'expense',
            paymentMethod: 'credit',
            bank: 'bb'
        });

        submit(window);

        const stateAfterSave = app.read('transactions');
        assert.equal(stateAfterSave.length, 2);
        assert.deepEqual(stateAfterSave.map(t => t.id), ['keep', 'edit-me']);
        assert.deepEqual(
            stateAfterSave[1],
            {
                id: 'edit-me',
                description: 'Novo',
                amount: 250,
                date: '2026-06-09',
                category: 'compras',
                type: 'expense',
                paymentMethod: 'credit',
                bank: 'bb'
            }
        );
        assert.deepEqual(storedTransactions(window), stateAfterSave);
        assert.match(document.getElementById('toastContainer').textContent, /atualizada/);
    } finally {
        app.close();
    }
});

test('deleteTransaction removes only the confirmed transaction', async () => {
    const app = await loadApp({
        transactions: [tx({ id: 'a', amount: 100, paymentMethod: 'credit' }), tx({ id: 'b', amount: 30, paymentMethod: 'credit' })],
        now: NOW
    });
    try {
        const { window, document } = app;

        window.deleteTransaction('a');

        assert.deepEqual(app.read('transactions').map(t => t.id), ['b']);
        assert.deepEqual(storedTransactions(window), app.read('transactions'));
        assert.equal(document.getElementById('totalCredit').textContent, window.formatCurrency(30));
        assert.match(document.getElementById('toastContainer').textContent, /excluída/);
    } finally {
        app.close();
    }
});

test('deleteTransaction keeps everything when the confirmation is declined', async () => {
    const app = await loadApp({ transactions: [tx({ id: 'a' })], now: NOW });
    try {
        const { window } = app;
        window.confirm = () => false;

        window.deleteTransaction('a');

        assert.deepEqual(app.read('transactions').map(t => t.id), ['a']);
        assert.deepEqual(storedTransactions(window).map(t => t.id), ['a']);
    } finally {
        app.close();
    }
});

test('closeModal hides the modal, including via overlay click and Escape', async () => {
    const app = await loadApp({ transactions: [], now: NOW });
    try {
        const { window, document } = app;
        const modal = document.getElementById('transactionModal');

        window.openModal();
        modal.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
        assert.ok(!modal.classList.contains('active'));

        window.openModal();
        document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        assert.ok(!modal.classList.contains('active'));
    } finally {
        app.close();
    }
});

test('Ctrl+N opens the new transaction modal', async () => {
    const app = await loadApp({ transactions: [], now: NOW });
    try {
        const { window, document } = app;

        document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'n', ctrlKey: true, bubbles: true, cancelable: true }));

        assert.ok(document.getElementById('transactionModal').classList.contains('active'));
        assert.equal(document.getElementById('modalTitle').textContent, 'Nova Transação');
    } finally {
        app.close();
    }
});

test('exportData downloads a dated JSON snapshot of the transactions', async () => {
    const transactions = [tx({ id: 'a' })];
    const app = await loadApp({ transactions, now: NOW });
    try {
        const { window, document } = app;
        const blobs = [];
        window.URL.createObjectURL = blob => {
            blobs.push(blob);
            return 'blob:mock';
        };
        let revoked = null;
        window.URL.revokeObjectURL = url => {
            revoked = url;
        };
        const clicked = [];
        window.HTMLAnchorElement.prototype.click = function click() {
            clicked.push({ href: this.href, download: this.download });
        };

        window.exportData();

        assert.equal(blobs.length, 1);
        assert.equal(blobs[0].type, 'application/json');
        const payload = JSON.parse(await blobText(window, blobs[0]));
        assert.deepEqual(payload.transactions, transactions);
        assert.equal(payload.exportDate, NOW.toISOString());
        assert.deepEqual(clicked, [{ href: 'blob:mock', download: 'fincontrol_backup_2026-06-15.json' }]);
        assert.equal(revoked, 'blob:mock');
        assert.match(document.getElementById('toastContainer').textContent, /exportados/);
    } finally {
        app.close();
    }
});

test('showToast renders and then removes the notification', async () => {
    const app = await loadApp({ transactions: [], now: NOW });
    try {
        const { window, document } = app;
        const container = document.getElementById('toastContainer');

        window.showToast('Falhou', 'error');

        const toast = container.querySelector('.toast');
        assert.ok(toast.classList.contains('error'));
        assert.match(toast.textContent, /❌/);
        assert.match(toast.textContent, /Falhou/);

        await new Promise(res => window.setTimeout(res, 3400));
        assert.equal(container.querySelectorAll('.toast').length, 0);
    } finally {
        app.close();
    }
});
