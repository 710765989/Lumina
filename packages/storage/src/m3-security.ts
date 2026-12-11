import type Database from 'better-sqlite3';
import {createHash} from 'node:crypto';
import path from 'node:path';
import type {LuminaDatabase} from './index.js';
export function vaultPathHash(file:string){return createHash('sha256').update(path.resolve(file).normalize('NFC').toLocaleLowerCase()).digest('hex');}
export function initializeM3Security(db:LuminaDatabase){db.exec(`
 CREATE TABLE IF NOT EXISTS vault_items(id TEXT PRIMARY KEY,source_media_id TEXT NOT NULL UNIQUE,source_path_hash TEXT NOT NULL UNIQUE,restore_path_hash TEXT,metadata TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'importing',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,error TEXT);
 CREATE TABLE IF NOT EXISTS vault_jobs(id TEXT PRIMARY KEY,action TEXT NOT NULL,items TEXT NOT NULL,options TEXT NOT NULL DEFAULT '{}',position INTEGER NOT NULL DEFAULT 0,state TEXT NOT NULL DEFAULT 'paused',error TEXT);
 CREATE INDEX IF NOT EXISTS idx_vault_state ON vault_items(state);
 CREATE INDEX IF NOT EXISTS idx_vault_restore_path ON vault_items(restore_path_hash);
 `);}
const sourceLookups=new WeakMap<LuminaDatabase,Database.Statement>();
export function isVaultSource(db:LuminaDatabase,file:string){let query=sourceLookups.get(db);if(!query){query=db.prepare('SELECT 1 FROM vault_items WHERE source_path_hash=? OR restore_path_hash=?');sourceLookups.set(db,query);}const hash=vaultPathHash(file);return Boolean(query.get(hash,hash));}

