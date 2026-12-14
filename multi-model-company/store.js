'use strict';

/**
 * Saved runs. One small JSON file next to the server, newest first.
 * No database, no dependency, no surprises.
 */

const fs = require('fs');
const path = require('path');
const demo = require('./demo-runs');

const FILE = path.join(__dirname, 'data', 'runs.json');
const MAX_RUNS = 40;

function readAll() {
  try {
    const raw = fs.readFileSync(FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return null;
  }
}

function writeAll(runs) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(runs, null, 2), 'utf8');
  fs.renameSync(tmp, FILE);
}

/** First boot: fill the gallery with the demo runs so it is never empty. */
function ensureSeeded() {
  const existing = readAll();
  if (existing === null) {
    writeAll(demo.seedRuns());
    return;
  }
  if (existing.length === 0) writeAll(demo.seedRuns());
}

function list(limit = 12) {
  const runs = readAll() || [];
  return runs.slice(0, limit);
}

function get(id) {
  const runs = readAll() || [];
  return runs.find((r) => r.id === id) || null;
}

async function save(run) {
  const runs = readAll() || [];
  const next = [run, ...runs.filter((r) => r.id !== run.id)].slice(0, MAX_RUNS);
  writeAll(next);
  return run;
}

module.exports = { ensureSeeded, list, get, save, FILE };
