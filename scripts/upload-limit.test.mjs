import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitUpload } from '../src/utils/uploadLimit.js';

const file = (kb, type, name) => new File([new Uint8Array(kb * 1024)], name, { type });
const form = (...files) => { const body = new FormData(); body.append('tajuk', 'Ujian'); files.forEach((item) => body.append('lampiran_fail', item)); return body; };
const half = async (photo) => file(100, 'image/jpeg', photo.name);

test('uploads are untouched when they fit or when no limit is set', async () => {
  const small = form(file(200, 'image/png', 'a.png')), large = form(file(3000, 'image/png', 'a.png'));
  assert.equal(await fitUpload(small, 1, half), small);
  assert.equal(await fitUpload(large, 0, half), large);
});

test('only photos shrink when the total is too large, and other fields survive in order', async () => {
  const result = await fitUpload(form(file(900, 'image/png', 'a.png'), file(300, 'application/pdf', 'b.pdf')), 1, half);
  assert.equal(result.get('tajuk'), 'Ujian');
  assert.deepEqual(result.getAll('lampiran_fail').map((item) => [item.name, item.size]), [['a.png', 102400], ['b.pdf', 307200]]);
});

test('a total that is still too large is refused in Malay', async () => {
  await assert.rejects(fitUpload(form(file(1500, 'application/pdf', 'b.pdf')), 1, half), /melebihi 1 MB/);
  await assert.rejects(fitUpload(form(file(1500, 'image/png', 'rosak.png')), 1, async () => { throw new Error('decode'); }), /melebihi 1 MB/);
});
