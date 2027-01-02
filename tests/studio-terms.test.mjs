// What each role has, and in which words (story 11.7; specs studio-roles, studio-screens): the owner and accounting the places and words of
// QuickBooks Online, everyone else an atelier's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROLES, can, keepsBooks } from '../js/studio/roles.js';
import { inTerms, termsFor } from '../js/studio/terms.js';

test('the owner and accounting keep the books; the others have the work, and no money', () => {
  assert.deepEqual(Object.keys(ROLES).filter(keepsBooks), ['owner', 'accounting']); assert.deepEqual(ROLES.owner.tabs, ['today', 'sales', 'expenses', 'reports', 'atelier']); assert.equal(ROLES.accounting.tabs, ROLES.owner.tabs);
  for (const r of ['designer', 'patternmaker']) assert.deepEqual(ROLES[r].tabs, ['today', 'clients', 'orders']); for (const r of ['seamstress', 'assistant']) assert.deepEqual(ROLES[r].tabs, ['today', 'orders']);
  for (const [id, r] of Object.entries(ROLES)) { assert.equal(r.finance, keepsBooks(id), `${id}: the money key`); assert.equal(can(id, 'money'), keepsBooks(id), id); assert.equal(can(id, 'costing'), keepsBooks(id), id); assert.equal(r.manage, id === 'owner', id); assert.ok(can(id, 'orders'), id); }
  assert.ok(can('accounting', 'clients') && !can('accounting', 'designs'), 'accounting sees the customers, and no designs'); assert.ok(!can('seamstress', 'clients')); assert.throws(() => can('tailor', 'orders'), /Not a role/); assert.throws(() => keepsBooks('tailor'), /Not a role/);
});
test('the app\'s own words change with the role: one and many, small and capital; nothing else does', () => {
  const books = termsFor('accounting'), work = termsFor('designer');
  assert.equal(inTerms(books, 'Clients: delete this client? The client\'s quotations stay. Suppliers'), 'Customers: delete this customer? The customer\'s estimates stay. Vendors'); assert.equal(inTerms(books, 'Quotation, supplier'), 'Estimate, vendor');
  assert.equal(inTerms(books, 'The clientele, and CLIENT'), 'The clientele, and CLIENT', 'whole words in the writing the app has'); assert.equal(inTerms(work, 'Clients, quotations and suppliers'), 'Clients, quotations and suppliers'); assert.equal(termsFor('owner'), books); assert.equal(termsFor('seamstress'), work);
});
