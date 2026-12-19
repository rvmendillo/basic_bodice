// ezdxf (the most widely used open DXF library) audits every exported DXF: structure, tables, blocks and entities.
// CI installs ezdxf 1.4.2 (.github/workflows/ci.yml); locally: python3 -m pip install ezdxf==1.4.2.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULTS, compute } from '../js/calc.js';
import { computeSkirt } from '../js/skirt.js';
import { toDXF } from '../js/dxf.js';

const AUDIT = `
import sys, json, ezdxf
out = []
for f in sys.argv[1:]:
    doc = ezdxf.readfile(f)
    a = doc.audit()
    blocks = [b.name for b in doc.blocks if not b.name.startswith('*')]
    layers = sorted({e.dxf.layer for b in doc.blocks if not b.name.startswith('*') for e in b})
    out.append({'version': doc.dxfversion, 'errors': len(a.errors), 'fixes': len(a.fixes), 'blocks': blocks,
                'inserts': len(doc.modelspace().query('INSERT')), 'layers': layers})
print(json.dumps(out))
`;

test('ezdxf audits every exported DXF clean: AAMA blocks, one insert each, AAMA layers only', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dxf-'));
  try {
    const cases = [
      [compute({ ...DEFAULTS }, { seam: 0.625 }), 2], [compute({ ...DEFAULTS }, { pattern: 1 }), 2],
      [computeSkirt({ ...DEFAULTS }, { seam: 0.5 }), 3], [computeSkirt({ ...DEFAULTS, bust: 44, waist: 36, hip: 47 }, {}), 3],
    ];
    const files = cases.map(([c], i) => { const f = join(dir, `p${i}.dxf`); writeFileSync(f, toDXF(c, { size: '8' })); return f; });
    const res = JSON.parse(execFileSync(process.env.EZDXF_PYTHON || 'python3', ['-c', AUDIT, ...files], { encoding: 'utf8' }));
    res.forEach((r, i) => {
      assert.equal(r.version, 'AC1009', 'R12, as DXF-AAMA requires');
      assert.equal(r.errors, 0); assert.equal(r.fixes, 0);
      assert.equal(r.blocks.length, cases[i][1]); assert.equal(r.inserts, cases[i][1]);
      assert.ok(r.layers.every((l) => ['1', '6', '7', '8', '14', '15'].includes(l)), r.layers.join());
    });
  } finally { rmSync(dir, { recursive: true }); }
});
