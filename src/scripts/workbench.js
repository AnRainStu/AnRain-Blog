import {translate,language,localPath,locale} from '../i18n';
const t=key=>translate(location.pathname)(key);
const route=path=>localPath(path,language(location.pathname));
import {HW} from './hardware.js';
import projects from '../../content/projects.json';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = t => t.replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

const bootAt=performance.now();
const fmtUp = ms => { const s = ms / 1000 | 0; return [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(n => String(n).padStart(2, '0')).join(':'); };
  const neofetch = () => [
    '<span class="t-k">      /\\       </span>  <span class="t-p">anrain</span>@<span class="t-p">junkyard</span>',
    '<span class="t-k">     /  \\      </span>  <span class="t-d">-----------------</span>',
    '<span class="t-k">    / /\\ \\     </span>  <span class="t-c">OS</span>      macOS Ventura (OpenCore)',
    '<span class="t-k">   / ____ \\    </span>  <span class="t-c">Host</span>    H61 X7-VB',
    '<span class="t-k">  /_/    \\_\\ ✦ </span>  <span class="t-c">CPU</span>     Intel Xeon E3-1225 v2 (4) @ 3.20GHz',
    '                  <span class="t-c">GPU</span>     NVIDIA Quadro K420',
    '                  <span class="t-c">Kernel</span>  Darwin 22',
    '                  <span class="t-c">Shell</span>   zsh',
    '                  <span class="t-c">Phones</span>  OnePlus 13T · OnePlus 6',
    '                  <span class="t-c">Uptime</span>  ' + fmtUp(performance.now() - bootAt),
    `                  <span class="t-c">Motto</span>   <span class="t-y">${t("能跑就行")}</span>`,
  ].join('\n');

  const norm = s => String(s).toLowerCase().replace(/[\s\-_·]/g, '');
  const findHw = q => {
    const k = norm(q);
    for (const cat of Object.keys(HW)) {
      const hit = HW[cat].items.find(i => norm(i.id) === k) || HW[cat].items.find(i => norm(i.name).includes(k) || norm(i.id).includes(k));
      if (hit) return {cat, item: hit};
    }
    return null;
  };
  const SLOT_COLORS = ['var(--slot-a)', 'var(--slot-b)', 'var(--slot-c)'];
  const fmtNum = v => (typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(v < 1 ? 2 : v < 10 ? 2 : 1).replace(/\.?0+$/, '')) : v);

let cmpApi=null;
export function mountWorkbench(){
  cmpApi=null;
  const cmp = $('#hx-cmp');

  if (cmp) {
    const pickEl = $('#hx-cmp-pick'), tableEl = $('#hx-cmp-table'), tierEl = $('#hx-tier'), tierSource = document.querySelector('[data-hx-source]');
    const initial = cat => (HW[cat].default || HW[cat].mine || []).slice(0, 3);
    const state = {cat: 'cpu', sel: initial('cpu').concat(['']), prices: {}};
    try { state.prices = JSON.parse(localStorage.getItem('hx-prices') || '{}'); } catch (_) {}
    const savePrices = () => { try { localStorage.setItem('hx-prices', JSON.stringify(state.prices)); } catch (_) {} };
    const itemOf = id => HW[state.cat].items.find(i => i.id === id);

    const renderPick = () => {
      const db = HW[state.cat];
      pickEl.innerHTML = '';
      ['A', 'B', 'C'].forEach((slot, idx) => {
        const box = document.createElement('div');
        box.className = 'hx-pick'; box.style.setProperty('--c', SLOT_COLORS[idx]);
        const opts = (idx === 2 ? `<option value="">— ${t("不选")} —</option>` : '') + db.items.map(i => `<option value="${i.id}">${esc(t(i.name))}${i.tag ? '（' + esc(t(i.tag)) + '）' : ''}</option>`).join('');
        box.innerHTML = `<span class="hx-pick-badge">${slot}</span><select aria-label="${t("对比项")} ${slot}">${opts}</select>` +
          (db.per.length ? `<label>${t("二手价")} ¥<input type="number" min="0" step="1" inputmode="decimal" placeholder="${t("可选")}" aria-label="${slot} · ${t("二手价")}"></label>` : '');
        const sel = $('select', box), price = $('input', box);
        sel.value = state.sel[idx] || '';
        sel.addEventListener('change', () => { state.sel[idx] = sel.value; renderPick(); renderTable(); });
        if (price) {
          price.value = state.prices[state.sel[idx]] || '';
          price.disabled = !state.sel[idx];
          price.addEventListener('input', () => { if (!state.sel[idx]) return; if (price.value) state.prices[state.sel[idx]] = +price.value; else delete state.prices[state.sel[idx]]; savePrices(); renderTable(); });
        }
        pickEl.appendChild(box);
      });
    };

    const renderTable = () => {
      const db = HW[state.cat];
      const cols = state.sel.map((id, idx) => ({item: id && itemOf(id), idx})).filter(c => c.item);
      tableEl.innerHTML = '';
      tableEl.style.setProperty('--n', cols.length);
      const row = (cls, k, cells) => {
        const r = document.createElement('div');
        r.className = 'hx-row ' + cls; r.style.setProperty('--n', cols.length);
        r.innerHTML = `<div class="hx-row-k">${k}</div>` + cells.join('');
        tableEl.appendChild(r);
      };
      row('hx-row-head', t('型号'), cols.map(c => `<div class="hx-cell" style="--c:${SLOT_COLORS[c.idx]}"><b><i></i>${esc(t(c.item.name))}</b><small>${c.item.tag ? esc(t(c.item.tag)) : '&nbsp;'}</small></div>`));
      const numRow = (label, unit, better, vals, cls = '', format) => {
        const nums = vals.filter(v => typeof v === 'number');
        const max = nums.length ? Math.max(...nums) : 0;
        const best = nums.length > 1 ? (better === 'lo' ? Math.min(...nums) : Math.max(...nums)) : null;
        const allSame = nums.length > 1 && nums.every(v => v === nums[0]);
        row(cls, label, vals.map((v, i) => {
          const c = cols[i], has = v !== undefined && v !== null && v !== '';
          if (!has) return `<div class="hx-cell na" style="--c:${SLOT_COLORS[c.idx]}"><span class="v">—</span></div>`;
          const isNum = typeof v === 'number', win = isNum && best !== null && !allSame && v === best && better;
          const w = isNum && max ? (v / max * 100).toFixed(1) + '%' : '0%';
          return `<div class="hx-cell${win ? ' win' : ''}" style="--c:${SLOT_COLORS[c.idx]};--w:${better ? w : '0%'}"><span class="v">${esc(t(format ? format(v) : String(fmtNum(v))) + (isNum ? unit || '' : ''))}</span>${better ? '<span class="bar"></span>' : ''}</div>`;
        }));
      };
      for (const [key, label, unit, better] of db.rows) numRow(t(label), unit, better, cols.map(c => c.item[key]), '', key === 'score' ? v => Number(v).toLocaleString('en-US') : undefined);
      for (const [key, label] of db.per) {
        const vals = cols.map(c => { const pr = state.prices[c.item.id]; return pr && c.item[key] ? Math.round(pr / c.item[key] * 10) / 10 : undefined; });
        if (vals.some(v => v !== undefined)) numRow(t(label) + '（¥）', '', 'lo', vals, 'hx-row-derived');
      }
      if (cols.length < 2) tableEl.insertAdjacentHTML('beforeend', `<div class="hx-row"><div class="hx-row-k">${t("提示")}</div><div class="hx-cell">${t("至少选两个才能对比。")}</div></div>`);
      cmp.dataset.parts = JSON.stringify(cols.map(c=>c.item));
      document.dispatchEvent(new Event('hx-cmp-change'));
      renderTier();
    };

    const renderTier = () => {
      if (!tierEl) return;
      const db = HW[state.cat];
      if (tierSource) tierSource.textContent = db.source || '';
      const scored = db.items.filter(i => typeof i.score === 'number').sort((a, b) => b.score - a.score);
      if (!scored.length) {
        tierEl.innerHTML = `<li class="hx-tier-empty">${t('手机 SoC 暂无统一跑分，先看规格对比。')}</li>`;
        return;
      }
      const top = scored[0].score;
      tierEl.innerHTML = scored.map((item, index) => `<li><button type="button" data-id="${item.id}" aria-pressed="${state.sel.includes(item.id)}"><span class="hx-tier-rank">${index + 1}</span><span class="hx-tier-name">${esc(t(item.name))}${item.tag ? `<i>${esc(t(item.tag))}</i>` : ''}</span><span class="hx-tier-bar" style="--w:${(item.score / top * 100).toFixed(1)}%"></span><span class="hx-tier-score">${item.score.toLocaleString('en-US')}</span></button></li>`).join('');
    };
    tierEl?.addEventListener('click', event => {
      const button = event.target.closest('button[data-id]');
      if (!button || state.sel.includes(button.dataset.id)) return;
      state.sel = [button.dataset.id, state.sel[0], state.sel[2]];
      renderPick(); renderTable();
    });

    const setCat = (cat, sel) => {
      state.cat = cat;
      state.sel = sel ? sel.concat(['', '', '']).slice(0, 3) : initial(cat).concat(['']);
      $$('.hx-cmp-tabs button', cmp).forEach(b => b.setAttribute('aria-selected', String(b.dataset.cat === cat)));
      renderPick(); renderTable();
    };
    $$('.hx-cmp-tabs button', cmp).forEach(b => b.addEventListener('click', () => setCat(b.dataset.cat)));
    $$('.hx-cmp-actions button', cmp).forEach(b => b.addEventListener('click', async () => {
      const act = b.dataset.act;
      if (act === 'mine') setCat(state.cat, HW[state.cat].mine.slice());
      else if (act === 'swap') { [state.sel[0], state.sel[1]] = [state.sel[1], state.sel[0]]; renderPick(); renderTable(); }
      else if (act === 'share') {
      const url = location.origin + (cmp.dataset.embedded ? route('/lab/') : location.pathname) + '#lab=' + [state.cat, ...state.sel.filter(Boolean)].join(',');
        const old = b.textContent;
        try { await navigator.clipboard.writeText(url); b.textContent = t("已复制 ✓"); } catch (_) { b.textContent = t("复制失败"); }
        setTimeout(() => { b.textContent = old; }, 1600);
      }
    }));

    const m = location.hash.match(/^#lab=([^#]+)/);
    if (m) {
      const [cat, ...ids] = m[1].split(',');
      if (Object.hasOwn(HW, cat)) { setCat(cat, ids.filter(id => HW[cat].items.some(i => i.id === id))); }
      else setCat('cpu');
    } else setCat('cpu');
    pickEl.style.minHeight = '';
    tableEl.style.minHeight = '';
    cmpApi = {setCat, get: () => ({cat: state.cat, items: state.sel.filter(Boolean).map(itemOf)})};
  }

}

  const shell = $('#hx-shell');
  if (shell && shell.showModal) {
    const out = $('#hx-shell-out'), input = $('#hx-shell-in'), form = $('#hx-shell-form'), cwdEl = $('#hx-shell-cwd');
    const dirs = {about:'/about/', skills:'/about/#skills', lab:'/lab/', projects:'/projects/', rom:'/rom/', contact:'/contact/'};
    const history = []; let hIdx = 0, cwd = '~', greeted = false;
    const print = h => { out.insertAdjacentHTML('beforeend', h + '\n'); out.scrollTop = out.scrollHeight; };
    const go = href => { shell.close(); const link=document.createElement('a'); link.href=route(href); document.body.append(link); link.click(); link.remove(); };
    const cmds = {
      help: () => [
        `<span class="t-k">${t("可用命令")}</span>`,
        `  <span class="t-p">whoami</span>          ${t("我是谁")}`,
        `  <span class="t-p">ls</span>              ${t("列出目录")}`,
        `  <span class="t-p">cd</span> &lt;dir&gt;        ${t("跳到对应板块（about / skills / lab / projects / rom / contact）")}`,
        `  <span class="t-p">neofetch</span>        ${t("看看我的垃圾堆主机")}`,
        `  <span class="t-p">hw</span> [cpu|gpu|soc]  ${t("列出硬件库")}`,
        `  <span class="t-p">compare</span> a b [c]   ${t("对比硬件参数")}`,
        `  <span class="t-p">projects</span>        ${t("列出开源项目")}`,
        `  <span class="t-p">rom</span>             ${t("进入一加 13T 刷机区")}`,
        `  <span class="t-p">github</span> / <span class="t-p">mail</span>   ${t("打开 GitHub / 发邮件")}`,
        '  <span class="t-p">date</span>  <span class="t-p">echo</span>  <span class="t-p">history</span>  <span class="t-p">clear</span>  <span class="t-p">exit</span>',
      ].join('\n'),
      whoami: () => t("AnRain，PH2。刷机的、写小工具的、捡垃圾的。"),
      ls: () => Object.keys(dirs).map(d => `<span class="t-c">${d}/</span>`).join('  ') + '  <span class="t-y">README.md</span>',
      pwd: () => '/home/anrain/' + (cwd === '~' ? '' : cwd),
      cd: a => {
        const d = (a[0] || '~').replace(/^~\/?|\/$/g, '');
        if (!d || d === '..') { cwd = '~'; cwdEl.textContent = '~'; go('/'); return ''; }
        if (!dirs[d]) return `cd: no such file or directory: ${esc(a[0])}`;
        cwd = d; cwdEl.textContent = '~/' + d; go(dirs[d]); return '';
      },
      cat: a => a[0] === 'README.md' ? `${t("你好，这里是 AnRain 的主页。")} ${t("输入 help 查看命令")}` : `cat: ${esc(a[0] || '')}: No such file or directory`,
      neofetch: () => neofetch(),
      projects: () => projects.map(p => `<a href="https://github.com/AnRainStu/${encodeURIComponent(p.name)}" target="_blank" rel="noopener">${esc(p.name)}</a>  ${esc(p.lang)}`).join('\n'),
      rom: () => { go('/rom/'); return `<span class="t-d">${t("正在进入刷机区…")}</span>`; },
      github: () => { window.open('https://github.com/AnRainStu', '_blank', 'noopener'); return 'opening github.com/AnRainStu …'; },
      mail: () => { return t("邮箱地址未公开，请通过 GitHub 或 QQ 群联系。"); },
      date: () => new Date().toString(),
      echo: a => esc(a.join(' ').replace(/\$CONTACT/g, `GitHub @AnRainStu · ${t("QQ群")} 1028871057`)),
      history: () => history.map((h, i) => `  ${String(i + 1).padStart(3)}  ${esc(h)}`).join('\n'),
      clear: () => { out.innerHTML = ''; return null; },
      exit: () => { shell.close(); return null; },
      hw: a => {
        const cats = Object.hasOwn(HW,a[0]) ? [a[0]] : Object.keys(HW);
        const NL = String.fromCharCode(10);
        return cats.map(c => `<span class="t-k">${t(HW[c].name)}</span>` + NL + HW[c].items.map(i => `  <span class="t-c">${i.id.padEnd(12)}</span>${esc(t(i.name))}`).join(NL)).join(NL) + NL + `<span class="t-d">${t("用法")}: compare e3-1225v2 e5-2680v4</span>`;
      },
      compare: a => {
        if (a.length < 2) return `${t("用法")}: compare &lt;A&gt; &lt;B&gt; [C] · hw`;
        const found = a.slice(0, 3).map(findHw);
        const bad = a.slice(0, 3).filter((_, i) => !found[i]);
        if (bad.length) return `${t("找不到")}: ${esc(bad.join(', '))} · hw`;
        const cat = found[0].cat;
        if (found.some(f => f.cat !== cat)) return t("CPU、显卡、SoC 不能混着比。");
        const db = HW[cat], items = found.map(f => f.item);
        const pad = (t, n) => { t = String(t); let w = 0; for (const ch of t) w += ch.charCodeAt(0) > 255 ? 2 : 1; return t + ' '.repeat(Math.max(1, n - w)); };
        const lines = [pad('', 12) + items.map(i => `<span class="t-k">${esc(pad(i.name, 20))}</span>`).join('')];
        for (const [key, label, unit] of db.rows) lines.push(`<span class="t-d">${esc(pad(t(label), 12))}</span>` + items.map(i => esc(pad(i[key] === undefined || i[key] === '' ? '—' : t(String(fmtNum(i[key]))) + (typeof i[key] === 'number' ? unit || '' : ''), 20))).join(''));
        if (cmpApi) cmpApi.setCat(cat, items.map(i => i.id));
        const NL = String.fromCharCode(10);
        return lines.join(NL) + NL + (cmpApi ? `<span class="t-d">${t("已同步到页面上的对比工具。")}</span>` : `<a href="${route('/lab/')}#lab=${[cat,...items.map(i=>i.id)].join(',')}">${t("在实验室打开对比")} →</a>`);
      },
      sudo: () => '<span class="t-y">anrain is not in the sudoers file. This incident will be reported.</span>',
      rm: a => a.join(' ').includes('-rf') ? t("想得美。这些垃圾都是宝贝。") : t("拒绝删除。"),
      vim: () => t("你进去了，但你出得来吗？"),
    };
    cmds.ll = cmds.ls; cmds['?'] = cmds.help;
    const exec = line => {
      const raw = line.trim();
      if (!raw) return;
      print(`<span class="t-p">➜</span> <span class="t-c">${cwd === '~' ? '~' : '~/' + cwd}</span> ${esc(raw)}`);
      history.push(raw); hIdx = history.length;
      const [name, ...args] = raw.split(/\s+/);
      const fn = Object.hasOwn(cmds, name.toLowerCase()) && cmds[name.toLowerCase()];
      const res = fn ? fn(args) : `zsh: command not found: ${esc(name)}  <span class="t-d">(${t("输入 help 查看命令")})</span>`;
      if (res) print(res);
    };
    const openShell = () => {
      if (shell.open) return;
      shell.showModal();
      if (!greeted) { greeted = true; print('<span class="t-d">Last login: ' + new Date().toLocaleString(locale(location.pathname)) + ` on ttys000</span>\n${t("随便敲。输入")} <span class="t-p">help</span> ${t("查看命令，")} <kbd>Esc</kbd> ${t("关闭。")}\n`); }
      setTimeout(() => input.focus(), 30);
    };
    form.addEventListener('submit', e => { e.preventDefault(); const v = input.value; input.value = ''; exec(v); });
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowUp' && hIdx > 0) { input.value = history[--hIdx]; e.preventDefault(); }
      else if (e.key === 'ArrowDown') { hIdx = Math.min(history.length, hIdx + 1); input.value = history[hIdx] || ''; e.preventDefault(); }
      else if (e.key === 'Tab') {
        e.preventDefault();
        const [n, a] = input.value.split(/\s+/);
        if (a !== undefined) { const m = Object.keys(dirs).filter(d => d.startsWith(a)); if (m.length === 1) input.value = n + ' ' + m[0]; }
        else { const m = Object.keys(cmds).filter(c => c.startsWith(n)); if (m.length === 1) input.value = m[0] + ' '; else if (m.length) print(m.join('  ')); }
      } else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); out.innerHTML = ''; }
    });
    $('.hx-shell-close').addEventListener('click', () => shell.close());
    shell.addEventListener('click', e => { if (e.target === shell) shell.close(); });
    $$('.hx-shell-btn').forEach(b => b.addEventListener('click', openShell));
    addEventListener('keydown', e => {
      const el = document.activeElement, typing = el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
      if ((e.key === '/' && !typing && !document.querySelector('dialog[open]')) || (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); openShell(); }
    });
  }


export function mountContact(){
  $$('.copy-qq').forEach(btn => btn.addEventListener('click', async () => {
    const em = $('em', btn);
    try { await navigator.clipboard.writeText(btn.dataset.copy); em.textContent = t("已复制 ✓"); }
    catch (_) { em.textContent = t("请手动复制"); }
    setTimeout(() => { em.textContent = t("点击复制"); }, 1800);
  }));

}
