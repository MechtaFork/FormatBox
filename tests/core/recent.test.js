// Законы этапа 11 (проект): список недавних - новые сверху, тот же проект не повторяется, не больше 8, большие и
// битые выпадают; название - по первому клипу; пустой проект не сохраняется
import test from 'node:test';
import assert from 'node:assert/strict';
import { rng } from '../../web/core/rand.js';
import * as T from '../../web/core/timeline.js';
import * as RC from '../../web/core/recent.js';

test('недавние: новые сверху, id не повторяется, не больше 8; битые и слишком большие выпадают', () => {
  const r = rng(1101);
  let list = [];
  const ids = [];
  for (let k = 0; k < 200; k++) {
    const id = `p${Math.floor(r() * 12)}`;
    const e = { id, name: id, savedAt: k, json: r() < 0.05 ? 'x'.repeat(RC.RECENT_BYTES + 1) : `{"n":${k}}` };
    list = RC.addRecent(list, e);
    if (e.json.length <= RC.RECENT_BYTES) ids.unshift(id);
    assert.ok(list.length <= RC.RECENT_MAX);
    assert.equal(new Set(list.map((x) => x.id)).size, list.length);
    const want = [...new Set(ids)].slice(0, RC.RECENT_MAX);
    assert.deepEqual(list.map((x) => x.id), want);
    for (let i = 1; i < list.length; i++) assert.ok(list[i - 1].savedAt > list[i].savedAt);
  }
  assert.deepEqual(RC.addRecent([{ id: 1 }, null, { id: 'a', json: '{}', savedAt: 1 }], { id: 'b' }), [{ id: 'a', json: '{}', savedAt: 1 }]);
  assert.deepEqual(RC.removeRecent(list, list[0].id).length, list.length - 1);
  assert.match(RC.newProjectId(() => 0.5), /^p[a-z0-9]+$/);
});

test('название и содержимое: по первому клипу без расширения; пустой - нечего сохранять', () => {
  let p = T.newProject();
  assert.equal(RC.hasContent(p), false);
  assert.equal(RC.projectTitle(p), '');
  p = T.addAudio(p, { src: 'm', name: 'Песня.mp3', dur: 3, start: 0 });
  assert.equal(RC.projectTitle(p), 'Песня');
  p = T.addClip(p, { src: 'v', name: 'Отпуск 2026.MP4', dur: 3 });
  assert.equal(RC.projectTitle(p), 'Отпуск 2026');
  assert.equal(RC.hasContent(p), true);
});
