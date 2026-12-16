(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const KEY = 'ecell-judging-v1';

const CRITERIA = [
  { id: 'p',  short: 'P',  name: 'Problem Clarity & Relevance',      max: 20, q: 'Is the problem real, specific, and worth solving?',
    tiers: [['Needs Work', 0, 8, 'Vague or exaggerated problem; weak justification.'], ['Solid', 9, 15, 'Clear, relatable problem with a defined audience.'], ['Standout', 16, 20, 'Sharp, urgent pain point backed by strong real-world insight or data.']] },
  { id: 'pt', short: 'PT', name: 'Product Thinking & Innovation',    max: 25, q: 'How well does the product solve the problem? Is the user experience logical and distinct?',
    tiers: [['Needs Work', 0, 10, 'Generic idea; unclear how the product actually works.'], ['Solid', 11, 18, 'Practical solution with a logical user flow and clear differentiation.'], ['Standout', 19, 25, 'Well-crafted, original product design with a strong, defensible USP.']] },
  { id: 'bv', short: 'BV', name: 'Business Viability & Feasibility', max: 20, q: 'Can this actually be built and monetized? Are the GTM plan and risks realistic?',
    tiers: [['Needs Work', 0, 8, 'No clear revenue model; ignores obvious operational hurdles.'], ['Solid', 9, 15, 'Reasonable monetization and customer acquisition plan.'], ['Standout', 16, 20, 'Realistic execution roadmap, smart GTM strategy, and clear awareness of risks.']] },
  { id: 'd',  short: 'D',  name: 'Deck Quality & Structure',         max: 15, q: 'Is the 10–15 slide deck clean, well-paced, and easy to follow?',
    tiers: [['Needs Work', 0, 6, 'Text-heavy, cluttered, or missing core sections.'], ['Solid', 7, 11, 'Clean layout covering all essential slides in logical order.'], ['Standout', 12, 15, 'Crisp, visual, investor-style storytelling that enhances the pitch.']] },
  { id: 'l',  short: 'L',  name: 'Pitch Delivery, Q&A & Leadership', max: 20, q: 'Confidence, clarity, handling tough questions, and team coordination.',
    tiers: [['Needs Work', 0, 8, 'Reading off slides; freezes or gets defensive during Q&A.'], ['Solid', 9, 15, 'Clear speaking, good time management, and composed answers.'], ['Standout', 16, 20, 'Commanding presence, sharp on-the-spot thinking, and clear leadership potential for IIT Roorkee.']] }
];
const TIER = {
  leader: { label: 'Team Leader', short: 'Team Leader' },
  deleg:  { label: 'Delegation',  short: 'Delegation' },
  mentor: { label: 'Mentoring',   short: 'Mentoring' }
};
const tierOf = t => t >= 85 ? 'leader' : t >= 70 ? 'deleg' : 'mentor';
const liveLabel = t => t >= 85 ? 'Team Leader' : t >= 70 ? 'Delegation Ready' : 'Needs Mentoring';
const sizeLabel = n => +n === 1 ? 'Individual' : n + ' Members';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- state ---------- */
let teams = [];
try { teams = JSON.parse(localStorage.getItem(KEY)) || []; } catch { teams = []; }
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(teams)); } catch {} };
let filter = 'all', query = '', editingId = null;
const scores = Object.fromEntries(CRITERIA.map(c => [c.id, 0]));

/* ---------- toast / dialog ---------- */
function toast(msg, opts = {}) {
  const el = document.createElement('div');
  el.className = 'toast' + (opts.err ? ' err' : '');
  el.append(msg);
  if (opts.undo) {
    const b = document.createElement('button'); b.textContent = 'Undo';
    b.onclick = () => { opts.undo(); el.remove(); };
    el.append(b);
  }
  $('#toasts').append(el);
  setTimeout(() => el.remove(), opts.undo ? 6000 : 2800);
}
function dialog(title, html, actions) {
  $('#dlgTitle').textContent = title;
  $('#dlgText').innerHTML = html;
  const box = $('#dlgActions'); box.innerHTML = '';
  actions.forEach(a => {
    const b = document.createElement('button');
    b.className = 'btn ' + (a.cls || 'soft'); b.textContent = a.label;
    b.onclick = () => { $('#dlg').close(); a.fn && a.fn(); };
    box.append(b);
  });
  $('#dlg').showModal();
}

/* ---------- criteria UI ---------- */
function buildCriteria() {
  $('#criteria').innerHTML = CRITERIA.map(c => `
    <div class="crit" data-id="${c.id}">
      <div class="crit-top">
        <div><h3><i class="n">0${CRITERIA.indexOf(c)+1}</i>${c.name}<em>(0–${c.max} pts)</em></h3><p>${c.q}</p></div>
        <label class="num"><input type="number" min="0" max="${c.max}" value="0" inputmode="numeric" aria-label="${c.name} score">/${c.max}</label>
      </div>
      <input class="slider" type="range" min="0" max="${c.max}" value="0" aria-label="${c.name} slider">
      <div class="tiers">${c.tiers.map((t, i) => `<button type="button" class="tier" data-t="${i}" data-mid="${Math.round((t[1] + t[2]) / 2)}"><b>${t[0]} (${t[1]}–${t[2]})</b>${t[3]}</button>`).join('')}</div>
    </div>`).join('');
  document.querySelectorAll('.crit').forEach(el => {
    const c = CRITERIA.find(x => x.id === el.dataset.id);
    const num = $('input[type=number]', el), sl = $('.slider', el);
    const set = v => { v = Math.max(0, Math.min(c.max, Math.round(+v) || 0)); scores[c.id] = v; sl.value = v; paintCrit(c.id); update(); };
    sl.addEventListener('input', () => set(sl.value));
    num.addEventListener('input', () => { if (num.value === '') { scores[c.id] = 0; sl.value = 0; paintCrit(c.id, true); update(); } else set(num.value); });
    num.addEventListener('blur', () => { num.value = scores[c.id]; });
    el.querySelectorAll('.tier').forEach(b => b.addEventListener('click', () => set(b.dataset.mid)));
  });
}
function paintCrit(id, keepNum) {
  const c = CRITERIA.find(x => x.id === id), el = $(`.crit[data-id="${id}"]`), v = scores[id];
  if (!keepNum) $('input[type=number]', el).value = v;
  $('.slider', el).style.setProperty('--p', (v / c.max * 100) + '%');
  el.querySelectorAll('.tier').forEach((b, i) => b.classList.toggle('on', v >= c.tiers[i][1] && v <= c.tiers[i][2]));
}
const total = () => CRITERIA.reduce((s, c) => s + scores[c.id], 0);
function update() {
  const t = total(), k = tierOf(t);
  $('#liveTotal').textContent = t; $('#liveTotal2').textContent = t;
  $('#liveTier').textContent = liveLabel(t); $('#liveTier').className = 'pill ' + k;
  $('#totalBar').dataset.tier = k;
  $('#meterFill').style.width = t + '%';
  const ring = $('#ringBar');
  ring.style.strokeDashoffset = 326.7 * (1 - t / 100);
  ring.style.stroke = k === 'leader' ? '#34d399' : k === 'deleg' ? '#60a5fa' : '#fbbf24';
}
function resetForm() {
  editingId = null;
  $('#scoreForm').reset();
  CRITERIA.forEach(c => { scores[c.id] = 0; paintCrit(c.id); });
  $('#formTitle').textContent = 'Live Team Scoring';
  $('#formSub').textContent = 'Score on the spot using the 100-point rubric';
  $('#btnSave').textContent = 'Save Score to Leaderboard';
  $('#fName').classList.remove('bad');
  update();
}

/* ---------- save / edit / delete ---------- */
$('#scoreForm').addEventListener('submit', e => {
  e.preventDefault();
  const name = $('#fName').value.trim();
  if (!name) { $('#fName').classList.add('bad'); $('#fName').focus(); toast('Team / Presenter name is required', { err: true }); return; }
  const rec = {
    id: editingId || (Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
    name, idea: $('#fIdea').value.trim() || 'Untitled Idea', size: +$('#fSize').value,
    judge: $('#fJudge').value.trim(), remarks: $('#fRemarks').value.trim(),
    s: { ...scores }, total: total(), at: Date.now()
  };
  const i = teams.findIndex(t => t.id === rec.id);
  if (i >= 0) teams[i] = rec; else teams.push(rec);
  persist();
  toast(`${i >= 0 ? 'Updated' : 'Saved'} "${name}" — ${rec.total}/100`);
  const keepJudge = rec.judge;
  resetForm(); $('#fJudge').value = keepJudge;
  render(rec.id);
  $('#leaderboard').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
$('#fName').addEventListener('input', e => e.target.classList.remove('bad'));
$('#btnFormReset').onclick = resetForm;

function editTeam(id) {
  const t = teams.find(x => x.id === id); if (!t) return;
  editingId = id;
  $('#fName').value = t.name; $('#fIdea').value = t.idea === 'Untitled Idea' ? '' : t.idea;
  $('#fSize').value = t.size; $('#fJudge').value = t.judge; $('#fRemarks').value = t.remarks;
  CRITERIA.forEach(c => { scores[c.id] = t.s[c.id]; paintCrit(c.id); });
  $('#formTitle').textContent = 'Editing: ' + t.name;
  $('#formSub').textContent = 'Update the scores, then save to replace the existing entry';
  $('#btnSave').textContent = 'Update Score';
  update();
  $('#scoring').scrollIntoView({ behavior: 'smooth' });
  $('#fName').focus({ preventScroll: true });
}
function deleteTeam(id) {
  const i = teams.findIndex(t => t.id === id); if (i < 0) return;
  const [gone] = teams.splice(i, 1); persist(); render();
  toast(`Removed "${gone.name}"`, { undo: () => { teams.splice(i, 0, gone); persist(); render(); } });
}
function showRemarks(id) {
  const t = teams.find(x => x.id === id); if (!t) return;
  const rows = CRITERIA.map(c => `<p><b>${c.name}:</b> ${t.s[c.id]}/${c.max}</p>`).join('');
  dialog(`${t.name} — ${t.total}/100`,
    `<p>${esc(t.idea)} · ${sizeLabel(t.size)}${t.judge ? ' · Judge: ' + esc(t.judge) : ''}</p>${rows}<p><b>Remarks:</b><br>${t.remarks ? esc(t.remarks) : '<i>No remarks recorded.</i>'}</p>`,
    [{ label: 'Close' }]);
}
$('#btnClear').onclick = () => {
  if (!teams.length) return toast('Leaderboard is already empty');
  dialog('Clear all scores?', `This permanently removes all ${teams.length} graded team(s) from this browser. Export a CSV or PDF first if you need a copy.`,
    [{ label: 'Cancel' }, { label: 'Clear All', cls: 'danger', fn: () => { teams = []; persist(); render(); toast('Leaderboard cleared'); } }]);
};

/* ---------- render ---------- */
const ranked = () => [...teams].sort((a, b) => b.total - a.total || a.at - b.at);
function render(flashId) {
  const all = ranked(), n = all.length;
  const rankOf = new Map(); all.forEach((t, i) => rankOf.set(t.id, i + 1));
  $('#sTotal').textContent = n;
  $('#sAvg').textContent = n ? (all.reduce((s, t) => s + t.total, 0) / n).toFixed(1) : '0.0';
  $('#sLead').textContent = all.filter(t => t.total >= 85).length;
  $('#sDel').textContent = all.filter(t => t.total >= 70 && t.total < 85).length;

  $('#podium').innerHTML = all.slice(0, 3).map((t, i) => `<div class="pod p${i + 1}"><small>#${i + 1} ${['CHAMPION', 'RUNNER-UP', 'THIRD PLACE'][i]}</small><b>${esc(t.name)}</b><span>${t.total}<small style="font-size:12px;font-family:inherit"> /100</small></span></div>`).join('');

  const q = query.toLowerCase();
  const list = all.filter(t => (filter === 'all' || tierOf(t.total) === filter) && (!q || (t.name + ' ' + t.idea).toLowerCase().includes(q)));
  $('#rows').innerHTML = list.map(t => {
    const r = rankOf.get(t.id), k = tierOf(t.total);
    return `<tr data-id="${t.id}" class="${t.id === flashId ? 'flash' : ''}">
      <td><span class="rank ${r <= 3 ? 'r' + r : ''}">#${r}</span></td>
      <td><div class="tn">${esc(t.name)}</div><div class="ti">${esc(t.idea)} · ${sizeLabel(t.size)}${t.judge ? ' · ' + esc(t.judge) : ''}</div></td>
      <td class="c bd">${CRITERIA.map(c => t.s[c.id]).join(' / ')}</td>
      <td class="c tot">${t.total}<small> /100</small></td>
      <td><span class="pill ${k}">${TIER[k].short}</span></td>
      <td class="r no-print"><span class="acts">
        <button class="ib" data-a="view" title="View remarks"><svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></svg></button>
        <button class="ib" data-a="edit" title="Edit scores"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/></svg></button>
        <button class="ib del" data-a="del" title="Delete"><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button>
      </span></td></tr>`;
  }).join('');
  const empty = $('#empty');
  empty.hidden = list.length > 0;
  if (!list.length && n) { $('#empty b').textContent = 'No matching teams'; $('#empty span').textContent = 'Try a different filter or search term.'; }
  else { $('#empty b').textContent = 'No teams graded yet'; $('#empty span').textContent = 'Fill out the live scoring form above to add the first team to the leaderboard.'; }
}
$('#rows').addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const id = b.closest('tr').dataset.id;
  ({ view: showRemarks, edit: editTeam, del: deleteTeam })[b.dataset.a](id);
});
$('#chips').addEventListener('click', e => {
  const b = e.target.closest('.chip'); if (!b) return;
  filter = b.dataset.f;
  document.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b));
  render();
});
$('#q').addEventListener('input', e => { query = e.target.value.trim(); render(); });

/* ---------- exports ---------- */
const stamp = () => new Date().toISOString().slice(0, 10);
function download(name, blob) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
$('#btnCsv').onclick = () => {
  if (!teams.length) return toast('Nothing to export yet', { err: true });
  const cell = v => { v = String(v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
  const head = ['Rank', 'Team / Presenter', 'Startup / Idea', 'Team Size', 'Judge', ...CRITERIA.map(c => `${c.name} (/${c.max})`), 'Total (/100)', 'Selection Tier', 'Remarks'];
  const rows = ranked().map((t, i) => [i + 1, t.name, t.idea, sizeLabel(t.size), t.judge, ...CRITERIA.map(c => t.s[c.id]), t.total, TIER[tierOf(t.total)].label, t.remarks]);
  const csv = [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n');
  download(`ecell-pitch-results-${stamp()}.csv`, new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  toast('CSV downloaded');
};
$('#btnPrint').onclick = () => window.print();
const logoData = () => new Promise(res => { const i = new Image(); i.onload = () => { try { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); res(c.toDataURL('image/png')); } catch { res(null); } }; i.onerror = () => res(null); i.src = 'assets/E-CELL_logo.png'; });
$('#btnPdf').onclick = async () => {
  if (!teams.length) return toast('Score at least one team before exporting', { err: true });
  if (!window.jspdf) return toast('PDF library failed to load', { err: true });
  const { jsPDF } = window.jspdf;
  const logo = await logoData();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth(), all = ranked();
  doc.setFillColor(11, 16, 32); doc.rect(0, 0, W, 74, 'F');
  doc.setFillColor(255); doc.roundedRect(36, 17, 42, 42, 6, 6, 'F');
  if (logo) doc.addImage(logo, 'PNG', 38, 19, 38, 38); else { doc.setTextColor(11, 16, 32); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text('EC', 57, 43, { align: 'center' }); }
  doc.setTextColor(255); doc.setFont('helvetica', 'bold');
  doc.setFontSize(17); doc.text('E-Cell Idea Pitch — HR Selection Sheet', 92, 38);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(165, 176, 214);
  doc.text('19th Dec — IIT Roorkee Selection  |  100-Point Rubric  |  Generated ' + new Date().toLocaleString(), 92, 55);
  const avg = (all.reduce((s, t) => s + t.total, 0) / all.length).toFixed(1);
  const stats = [['Teams graded', all.length], ['Average score', avg + '/100'], ['Team Leaders (85+)', all.filter(t => t.total >= 85).length], ['Delegation (70-84)', all.filter(t => t.total >= 70 && t.total < 85).length], ['Mentoring (<70)', all.filter(t => t.total < 70).length]];
  const bw = (W - 72 - 4 * 10) / 5;
  stats.forEach((s, i) => {
    const x = 36 + i * (bw + 10);
    doc.setFillColor(243, 245, 252); doc.roundedRect(x, 90, bw, 46, 8, 8, 'F');
    doc.setTextColor(107, 116, 145); doc.setFontSize(8.5); doc.text(s[0].toUpperCase(), x + 12, 106);
    doc.setTextColor(11, 16, 32); doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text(String(s[1]), x + 12, 126); doc.setFont('helvetica', 'normal');
  });
  const col = { leader: [5, 150, 105], deleg: [37, 99, 235], mentor: [180, 83, 9] };
  doc.autoTable({
    startY: 150, margin: { left: 36, right: 36, bottom: 40 },
    head: [['Rank', 'Team / Presenter', 'Startup / Idea', 'Size', 'Judge', ...CRITERIA.map(c => c.short + '\n/' + c.max), 'Total', 'Tier', 'Remarks']],
    body: all.map((t, i) => [i + 1, t.name, t.idea, t.size, t.judge || '-', ...CRITERIA.map(c => t.s[c.id]), t.total, TIER[tierOf(t.total)].label, t.remarks || '-']),
    theme: 'grid', styles: { fontSize: 8.5, cellPadding: 5, lineColor: [229, 233, 242], textColor: [27, 34, 64], overflow: 'linebreak' },
    headStyles: { fillColor: [21, 27, 51], textColor: 255, halign: 'center', fontSize: 8 },
    alternateRowStyles: { fillColor: [250, 251, 254] },
    columnStyles: { 0: { halign: 'center', cellWidth: 34, fontStyle: 'bold' }, 1: { cellWidth: 100, fontStyle: 'bold' }, 2: { cellWidth: 110 }, 3: { halign: 'center', cellWidth: 28 }, 4: { cellWidth: 60 },
      5: { halign: 'center', cellWidth: 28 }, 6: { halign: 'center', cellWidth: 28 }, 7: { halign: 'center', cellWidth: 28 }, 8: { halign: 'center', cellWidth: 28 }, 9: { halign: 'center', cellWidth: 28 },
      10: { halign: 'center', cellWidth: 36, fontStyle: 'bold', fontSize: 10 }, 11: { halign: 'center', cellWidth: 62, fontStyle: 'bold' } },
    didParseCell(d) {
      if (d.section === 'body' && d.column.index === 11) d.cell.styles.textColor = col[tierOf(all[d.row.index].total)];
    },
    didDrawPage() {
      const h = doc.internal.pageSize.getHeight();
      doc.setFontSize(8); doc.setTextColor(140, 148, 175);
      doc.text('E-Cell Idea Pitch Judging Dashboard', 36, h - 18);
      doc.text('Page ' + doc.internal.getNumberOfPages(), W - 36, h - 18, { align: 'right' });
    }
  });
  doc.save(`ecell-pitch-selection-sheet-${stamp()}.pdf`);
  toast('PDF downloaded');
};

/* ---------- timer ---------- */
const CIRC = 119.4;
let dur = 480, left = 480, run = null, over = false, actx;
const fmt = s => { const a = Math.abs(s); return (s < 0 ? '+' : '') + String(Math.floor(a / 60)).padStart(2, '0') + ':' + String(a % 60).padStart(2, '0'); };
function beep(n = 1) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    for (let i = 0; i < n; i++) {
      const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + i * .25;
      o.frequency.value = 880; g.gain.setValueAtTime(.15, t); g.gain.exponentialRampToValueAtTime(.001, t + .2);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + .2);
    }
  } catch {}
}
function paintTimer() {
  $('#timerRead').textContent = fmt(left);
  const frac = Math.max(0, left) / dur;
  $('#timerBar').style.strokeDashoffset = CIRC * (1 - frac);
  $('#timer').dataset.state = left < 0 ? 'over' : left <= 60 && run ? 'warn' : 'idle';
}
function tick() {
  left--;
  if (left === 60 && dur > 60) beep(1);
  if (left === 0) beep(3);
  paintTimer();
}
function setRun(on) {
  if (on && !run) run = setInterval(tick, 1000);
  if (!on && run) { clearInterval(run); run = null; }
  $('#timerGo').textContent = run ? 'Pause' : (left < dur ? 'Resume' : 'Start');
  paintTimer();
}
$('#timerGo').onclick = () => setRun(!run);
$('#timerReset').onclick = () => { setRun(false); left = dur; $('#timerGo').textContent = 'Start'; paintTimer(); };
$('.timer-presets').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  document.querySelectorAll('.timer-presets button').forEach(x => x.classList.toggle('on', x === b));
  dur = left = +b.dataset.sec; setRun(false); $('#timerGo').textContent = 'Start'; paintTimer();
});

/* ---------- init ---------- */
buildCriteria(); resetForm(); render(); paintTimer();
})();
