/**
 * Reports which of index.html's script functions were exercised by the test suite.
 *
 * Usage: node tests/coverage-report.mjs <jsonl-file written by the harness>
 */
import { readFileSync, existsSync } from 'node:fs';

const file = process.argv[2];

if (!file || !existsSync(file)) {
    console.error(`coverage data not found: ${file}`);
    process.exit(1);
}

const declared = new Set();
const called = new Set();

for (const line of readFileSync(file, 'utf8').split('\n').filter(Boolean)) {
    const entry = JSON.parse(line);
    entry.declared.forEach(name => declared.add(name));
    entry.called.forEach(name => called.add(name));
}

const uncovered = [...declared].filter(name => !called.has(name));
const percent = ((declared.size - uncovered.length) / declared.size) * 100;

console.log(`function coverage: ${declared.size - uncovered.length}/${declared.size} (${percent.toFixed(1)}%)`);
if (uncovered.length) console.log(`uncovered: ${uncovered.join(', ')}`);
