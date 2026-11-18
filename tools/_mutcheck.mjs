// Быстрая проверка: каждый мутант списка находится в исходниках ровно один раз (без прогона законов)
import fs from 'node:fs';
import path from 'node:path';
import { loadMutants, applyMutant } from './mutate.js';
const list = await loadMutants();
for (const m of list) { const n = applyMutant(fs.readFileSync(path.join(process.cwd(), m.file), 'utf8'), m).n; if (n !== 1) console.log(n, m.file, '|', m.name, '|', String(m.from).slice(0, 90)); }
