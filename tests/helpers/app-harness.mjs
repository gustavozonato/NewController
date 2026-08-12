import { readFileSync, appendFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM, VirtualConsole } from 'jsdom';

const HERE = dirname(fileURLToPath(import.meta.url));
export const APP_HTML_PATH = resolve(HERE, '../../index.html');

const html = readFileSync(APP_HTML_PATH, 'utf8');
const APP_FUNCTIONS = [...html.matchAll(/^\s*function\s+([A-Za-z0-9_$]+)\s*\(/gm)].map(m => m[1]);

const calledFunctions = new Set();
const coverageOut = process.env.APP_COVERAGE_OUT;

if (coverageOut) {
    process.on('exit', () => {
        appendFileSync(coverageOut, `${JSON.stringify({ declared: APP_FUNCTIONS, called: [...calledFunctions] })}\n`);
    });
}

function instrument(window) {
    for (const name of APP_FUNCTIONS) {
        const original = window[name];
        if (typeof original !== 'function') continue;
        window[name] = function instrumented(...args) {
            calledFunctions.add(name);
            return original.apply(this, args);
        };
    }
}

/**
 * Boots index.html in a fresh jsdom window.
 *
 * The app's script uses `let`/`const` at the top level, so its state is script-scoped
 * rather than exposed on `window`; `read`/`run` reach it through `window.eval`.
 *
 * @param {object} [options]
 * @param {Array<object>|null} [options.transactions] state the app starts with; `null` leaves
 *   storage empty so the app seeds its own sample data
 * @param {Date} [options.now] value returned by `new Date()` inside the app
 */
export async function loadApp({ transactions = [], now } = {}) {
    const virtualConsole = new VirtualConsole();
    virtualConsole.on('jsdomError', () => {});

    const dom = new JSDOM(html, {
        url: 'http://localhost/',
        runScripts: 'dangerously',
        pretendToBeVisual: true,
        virtualConsole,
        beforeParse(window) {
            if (transactions !== null) {
                window.localStorage.setItem('fincontrol_transactions', JSON.stringify(transactions));
            }
            if (now) {
                const RealDate = window.Date;
                const fixed = now.getTime();
                class MockDate extends RealDate {
                    constructor(...args) {
                        super(...(args.length ? args : [fixed]));
                    }
                    static now() {
                        return fixed;
                    }
                }
                window.Date = MockDate;
            }
            window.confirm = () => true;
            window.alert = () => {};
            window.URL.createObjectURL = () => 'blob:mock';
            window.URL.revokeObjectURL = () => {};
        }
    });

    const { window } = dom;
    if (window.document.readyState === 'loading') {
        await new Promise(res => window.document.addEventListener('DOMContentLoaded', res, { once: true }));
    }
    instrument(window);

    /** Evaluates an expression in the app's global scope and returns a structured clone of it. */
    const read = expression => JSON.parse(window.eval(`JSON.stringify(${expression})`));
    /** Evaluates statements in the app's global scope. */
    const run = statements => window.eval(statements);

    if (transactions !== null) {
        // The app seeds demo data when storage is empty; replace it with exactly what the test asked for.
        run(`transactions = ${JSON.stringify(transactions)}; saveTransactions(); updateAll();`);
    }

    return {
        window,
        document: window.document,
        read,
        run,
        close: () => window.close()
    };
}

/** Convenience factory for a transaction record shaped like the app's own. */
export function tx(overrides = {}) {
    return {
        id: overrides.id ?? Math.random().toString(36).slice(2),
        description: 'Compra',
        amount: 100,
        date: '2026-06-15',
        category: 'alimentacao',
        type: 'expense',
        paymentMethod: 'credit',
        bank: 'nubank',
        ...overrides
    };
}

export function storedTransactions(window) {
    return JSON.parse(window.localStorage.getItem('fincontrol_transactions') ?? 'null');
}

/** Reads a Blob created inside jsdom as text. */
export function blobText(window, blob) {
    return new Promise((resolve, reject) => {
        const reader = new window.FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsText(blob);
    });
}

export { APP_FUNCTIONS };
