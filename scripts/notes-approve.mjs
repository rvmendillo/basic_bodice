#!/usr/bin/env node
// Approve a device's registration request (BBREQ1.… code made in the app) in the sealed notes, optionally removing
// the old approvals with the same name or owner first (--replace NAME). The entry is bound to the requesting device:
// its data key is wrapped by ECDH to a private key that never leaves that device, and it records the device's id (dev).
// NOTES_PASSPHRASE=… node scripts/notes-approve.mjs <request-code> [--replace NAME] [vault=notes/notes.enc.json]
// The passphrase is read from the environment only and never printed.
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { openVault, changeVault, passkeyRecipients, vaultRecipients } from '../js/vault.js';
import { readRequest, approveRequest } from '../js/faceid.js';

/**
 * The new vault text: approvals named or owned by `replace` removed, then the request approved; a device approved before
 * (its device ID, or its passkey on an entry with none) has its entry updated where it is (1.39.1).
 */
export async function approveInVault(text, key, code, replace = '') {
  const r = readRequest(code);
  for (const old of passkeyRecipients(text).filter((x) => replace && (x.name === replace || x.owner === replace))) text = await changeVault(text, key, { remove: old.id });
  const { replaces, ...entry } = await approveRequest(code, key, text);
  return { text: await changeVault(text, key, replaces ? { replace: { id: replaces, entry } } : { addPasskey: entry }), request: r, updated: !!replaces };
}
export const describe = (text) => vaultRecipients(text).map((x) => (x.type === 'passkey' ? `device: ${x.name}${x.owner ? ` (owner ${x.owner})` : ''}${x.pin ? ' (PIN)' : ''}${x.dev ? ` [device id ${x.dev}]` : ''}` : x.type === 'tag' ? `NFC tag: ${x.name}` : x.type));

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), ri = args.indexOf('--replace');
  const replace = ri >= 0 ? args.splice(ri, 2)[1] : '';
  const [code, file = existsSync('notes/users.enc.json') ? 'notes/users.enc.json' : 'notes/notes.enc.json'] = args; // split notes: only the small users file changes
  const pass = process.env.NOTES_PASSPHRASE;
  if (!code || !pass) { console.error('Usage: NOTES_PASSPHRASE=… node scripts/notes-approve.mjs <request-code> [--replace NAME] [vault]'); process.exit(2); }
  const text = readFileSync(file, 'utf8');
  const { key } = await openVault(text, { passphrase: pass });
  console.log('Before:\n  ' + describe(text).join('\n  '));
  const out = await approveInVault(text, key, code, replace);
  console.log(`Request: ${out.request.name}${out.request.owner ? ` (owner ${out.request.owner})` : ''}, ${out.request.at}, device id ${out.request.dev ?? 'none'}`);
  writeFileSync(`${file}.tmp`, out.text); renameSync(`${file}.tmp`, file);
  console.log('After:\n  ' + describe(out.text).join('\n  '));
}
