'use strict';
/**
 * @fileoverview Database connection setup
 */
import { DatabaseSync } from 'node:sqlite';
import { appEnv } from './appEnv.js';

/**
 * SQLite database connection
 * @type {DatabaseSync}
 */
export const db = new DatabaseSync(appEnv.sqliteDbPath);

// Initialize database schema if not exists
db.exec(`
CREATE TABLE IF NOT EXISTS devices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    key TEXT NOT NULL,
    last_seen_at INTEGER NULL DEFAULT NULL,
    created_at INTEGER DEFAULT (strftime('%s','now'))
);
`);
db.exec(`
CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id INTEGER NOT NULL,
    data TEXT,
    created_at INTEGER DEFAULT (strftime('%s','now')),
    FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
);
`);
