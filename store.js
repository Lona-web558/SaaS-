// store.js — minimal file-backed JSON datastore.
// No native modules required (safe for Render/Netlify-style deploys).
// Data lives in db/data.json and is loaded into memory on boot, then
// flushed to disk after every write. Fine for a demo/portfolio-scale CRM;
// swap for Postgres+Prisma later without touching route logic much,
// since everything goes through the same get/insert/update/remove API.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_FILE = path.join(__dirname, 'data.json');

const EMPTY = {
  organizations: [],
  users: [],
  auditLogs: [],
  invites: []
};

function load() {
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(EMPTY, null, 2));
    return JSON.parse(JSON.stringify(EMPTY));
  }
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (err) {
    console.error('Failed to parse data.json, reinitializing store:', err.message);
    fs.writeFileSync(DATA_FILE, JSON.stringify(EMPTY, null, 2));
    return JSON.parse(JSON.stringify(EMPTY));
  }
}

let db = load();

function persist() {
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
}

function id() {
  return crypto.randomBytes(12).toString('hex');
}

function collection(name) {
  if (!db[name]) db[name] = [];

  return {
    all() {
      return [...db[name]];
    },
    find(predicate) {
      return db[name].filter(predicate);
    },
    findOne(predicate) {
      return db[name].find(predicate) || null;
    },
    insert(record) {
      const withId = { id: id(), createdAt: new Date().toISOString(), ...record };
      db[name].push(withId);
      persist();
      return withId;
    },
    update(recordId, patch) {
      const idx = db[name].findIndex((r) => r.id === recordId);
      if (idx === -1) return null;
      db[name][idx] = { ...db[name][idx], ...patch, updatedAt: new Date().toISOString() };
      persist();
      return db[name][idx];
    },
    remove(recordId) {
      const before = db[name].length;
      db[name] = db[name].filter((r) => r.id !== recordId);
      persist();
      return db[name].length < before;
    },
    count(predicate) {
      return predicate ? db[name].filter(predicate).length : db[name].length;
    }
  };
}

module.exports = { collection, id };
