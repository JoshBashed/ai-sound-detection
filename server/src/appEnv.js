'use strict';
/**
 * @fileoverview Application environment configuration
 */

import { fileURLToPath } from 'node:url';
import path from 'node:path';

const fileName = fileURLToPath(import.meta.url);
const dirName = path.dirname(fileName);

/**
 * Application environment variables and paths
 * @type {{rootDir: string, staticDir: string, sqliteDbPath: string, port: number}}
 */
export const appEnv = {
    rootDir: path.resolve(dirName, '../'),
    staticDir: path.resolve(dirName, '../public'),
    sqliteDbPath: path.resolve(dirName, '../db.sqlite'),
    port: 3000
};
