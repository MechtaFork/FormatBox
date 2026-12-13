// Окно «Как пользоваться»: оглавление и разделы из core/help.js на текущем языке.
import { helpSections } from '../core/help.js';

// Ряд разделов на узком экране листается вбок: стрелка «дальше» видна, пока справа есть скрытые разделы
function wireMore(dlg) {
  const toc = dlg.querySelector('.help-toc');
  const more = dlg.querySelector('.help-more');
  const update = () => { more.hidden = toc.scrollLeft + toc.clientWidth >= toc.scrollWidth - 1; };
  if (!dlg.dataset.more) {
    dlg.dataset.more = '1';
    more.addEventListener('click', () => toc.scrollBy({ left: Math.max(80, toc.clientWidth * 0.7), behavior: 'smooth' }));
    toc.addEventListener('scroll', update, { passive: true });
    addEventListener('resize', update);
  }
  requestAnimationFrame(update);
  update();
}

export function renderHelp(dlg, lang, t) {
  const body = dlg.querySelector('.help-body');
  const toc = dlg.querySelector('.help-toc');
  dlg.querySelector('.help-title').textContent = t('help');
  dlg.querySelector('#helpClose').textContent = t('help.close');
  body.innerHTML = '';
  toc.innerHTML = '';
  for (const s of helpSections(lang)) {
    const sec = document.createElement('section');
    sec.id = `help-${s.id}`;
    sec.dataset.section = s.id;
    const h = document.createElement('h3');
    h.textContent = s.title;
    sec.append(h);
    for (const p of s.text) {
      if (typeof p === 'string') {
        const el = document.createElement('p');
        el.textContent = p;
        sec.append(el);
      } else if (p.list) {
        const ul = document.createElement('ul');
        for (const item of p.list) { const li = document.createElement('li'); li.textContent = item; ul.append(li); }
        sec.append(ul);
      } else {
        const dl = document.createElement('dl');
        dl.className = 'keys';
        for (const [k, v] of p.keys) {
          const dt = document.createElement('dt');
          for (const part of k.split(' / ')) { const kbd = document.createElement('kbd'); kbd.textContent = part; dt.append(kbd); }
          const dd = document.createElement('dd');
          dd.textContent = v;
          dl.append(dt, dd);
        }
        sec.append(dl);
      }
    }
    body.append(sec);
    const a = document.createElement('button');
    a.type = 'button';
    a.textContent = s.title;
    a.addEventListener('click', () => sec.scrollIntoView({ block: 'start', behavior: 'smooth' }));
    toc.append(a);
  }
  wireMore(dlg);
}
