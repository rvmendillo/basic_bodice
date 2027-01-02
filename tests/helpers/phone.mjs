// A phone with its Dressmaker and its Studio, for unit tests without a browser: what js/app.js and js/studio/session.js give the
// Studio's modules, on records in memory. Made-up people only.
import { openStore, memoryBackend, newScopeKey } from '../../js/studio/store.js';
import { hlcClock } from '../../js/studio/sync.js';
import { memoryKv } from '../../js/kv.js';
import { linkProfiles, linksOf } from '../../js/studio/people.js';
import { readAll } from '../../js/studio/records.js';
import { putDraft } from '../../js/drafts.js';
import { SAMPLE_NAME, makeProfile, uniqueName, give, cleanBody, cleanClient } from '../../js/profiles.js';
import { DEFAULTS } from '../../js/calc.js';

export const newKeys = async () => ({ studio: await newScopeKey(), finance: await newScopeKey(), old: [] });
let n = 0;
/** `person`'s phone `name`. Its `S` is what the Studio's modules get; `add(name, measurements, more)` adds a profile; `link()` brings both sides together. */
export async function phone(name, person, { keys = null, role = 'owner' } = {}) {
  const d = { profiles: [], store: null }, room = (r) => d.profiles.filter((p) => (p.org ?? '') === r);
  const S = d.S = { user: 'u1', room: '', device: name, role, box: memoryKv(), org: null, place: null, share: 'all', said: [], renew: () => {}, soon: () => {},
    ctx: {
      people: () => (person ? [{ id: 'u1', name: person }] : []), defaults: DEFAULTS, isSample: (p) => p.name === SAMPLE_NAME, toast: (t) => S.said.push(t),
      profiles: (r = '') => room(r).map((p) => ({ ...p, m: { ...p.m }, fitting: p.client?.fitting ?? '' })),
      newProfile: (want, { m, body }, fitting = '', r = '') => { const p = { ...makeProfile(uniqueName(want, room(r))), id: `${name}-${++n}`, ...(r ? { org: r } : {}) }; give(p, m); p.body = cleanBody(body); if (fitting) p.client = cleanClient({ fitting }); d.profiles.push(p); return { id: p.id, name: p.name }; },
      changeProfile: (id, { name: to, m, body, fitting, draft, private: alone }) => {
        const p = d.profiles.find((x) => x.id === id);
        if (to) p.name = uniqueName(to, room(p.org ?? '').filter((x) => x !== p)); if (m) give(p, m); if (body) p.body = cleanBody({ ...p.body, ...body }); if (fitting !== undefined) p.client = cleanClient({ ...p.client, fitting });
        if (draft) putDraft(p, draft); if (alone) p.private = alone; else if (alone === false) delete p.private;
        return { id, name: p.name };
      },
      dropProfile: (id) => { d.profiles = d.profiles.filter((p) => p.id !== id); },
    } };
  S.profiles = () => S.ctx.profiles(S.room);
  S.setShare = async (how) => { S.share = how; }; S.data = () => readAll(S.store);
  const backend = memoryBackend(), clock = hlcClock(name);
  S.setKeys = (k) => { S.all = k; S.keys = S.role === 'owner' || S.role === 'accounting' ? k : { studio: k.studio, old: [] }; S.store = openStore({ backend, keys: S.keys, user: 'u1', device: name, clock, who: () => ({ name: person, role: S.role }) }); S.whole = openStore({ backend, keys: k, user: 'u1', device: name, clock, who: () => ({ name: person, role: S.role }) }); d.store = S.store; };
  S.setKeys(keys ?? await newKeys());
  d.add = (called, m = {}, more = {}) => { const p = { ...makeProfile(called), id: `${name}-${++n}`, ...more }; give(p, m); d.profiles.push(p); return p; };
  d.link = () => linkProfiles(S); d.links = () => linksOf(S);
  /** The name of every client here that the others have too, or would; of those on this phone only (`alone`), and of every profile. */
  d.clients = async () => (await S.store.list('client')).filter((c) => !c.local).map((c) => c.name).sort();
  d.alone = async () => (await S.store.list('client')).filter((c) => c.local).map((c) => c.name).sort();
  d.names = () => d.profiles.map((p) => p.name).sort();
  d.client = async (called) => (await S.store.list('client')).find((c) => c.name === called) ?? null;
  return d;
}
/** What `from` has not sent yet goes to `to`, as the sync takes it there. */
export async function send(from, to) { const waiting = await from.S.whole.pending(); for (const { change } of waiting) if (change) await to.S.whole.applyRemote(change); await from.S.whole.sent(waiting.map((w) => w.mark)); }
