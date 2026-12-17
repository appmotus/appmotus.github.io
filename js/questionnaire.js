// Motus — Questionnaire de l'émotion (v55, complété en v56) : une note, quatre questions, sous « + Noter une émotion »
'use strict';

/* ───────────── Questionnaire de l'émotion ─────────────
   Réservé à l'administrateur tant que la version est figée (`nouveaute(55)`, constantes.js) : les autres comptes ne le voient pas.
   Un bouton « + Questionnaire » sous « + Noter une émotion » (Quotidien) ouvre : l'heure, la ville et le lieu, un encadré « Note » pour
   écrire librement, puis quatre questions. Chaque questionnaire est rangé dans la journée affichée (`jour.questionnaires` :
   [{id, time, ville, lieu, note, sens, emo, tete, lien}]), dans le journal chiffré : il fait partie des sauvegardes. Il n'entre ni dans
   les envois au thérapeute ni dans les exports : ces choix restent à faire.
   « Émotion » n'est pas une zone de texte ordinaire : on y écrit, et on y pose des émotions du répertoire (bouton « Répertoire des
   émotions »), chacune en un seul bloc, qui s'efface d'un coup. `emo` est une suite de morceaux : du texte (« ma phrase ») et des blocs
   ({f, i, w} : famille, intensité, mot). Un questionnaire d'avant, où `emo` était un simple texte, se lit comme un seul morceau de texte.
   Les questions, dans l'ordre : [clé enregistrée, id du champ, question, titre court affiché dans la liste]. */
const QUESTIONS_EMO = [
  ['sens', 'qSens', 'Sensations (ce qui se passe dans mon corps)', 'Sensations'],
  ['emo', 'qEmo', 'Émotion', 'Émotion'],
  ['tete', 'qTete', 'Qu’est-ce qui se passe dans ma tête ?', 'Dans ma tête'],
  ['lien', 'qLien', 'Lien avec le petit Cyprien', 'Le petit Cyprien'],
];
const dayQuests = d => d?.questionnaires || [];
let questId = null;
let qFam = FAM[0].k, qInt = 'm';   // la famille et l'intensité affichées dans le répertoire du questionnaire
let qRange = null;                  // où poser le prochain bloc : le curseur dans la zone Émotion, gardé quand on touche le répertoire

/* ── La zone Émotion : du texte et des blocs ── */
const emoSegs = v => Array.isArray(v) ? v.filter(s => typeof s === 'string' ? s : s?.w && FAMK[s.f]) : typeof v === 'string' && v.trim() ? [v] : [];
const emoVide = segs => !segs.some(s => typeof s !== 'string' || s.trim());
function blocEmo({f, i, w}) {
  const b = document.createElement('span');
  b.className = 'bloc'; b.contentEditable = 'false';
  b.style.setProperty('--fc', FAMK[f].c);
  Object.assign(b.dataset, {f, i, w}); b.textContent = w;
  return b;
}
/* Ce que contient la zone, dans l'ordre : le texte (un retour à la ligne compte) et les blocs */
function lireEmo(el) {
  const segs = []; let t = '';
  const pousse = () => { if (t) segs.push(t); t = ''; };
  const parcourir = n => {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) t += c.textContent.replace(/ /g, ' ');
      else if (c.dataset?.w) { pousse(); segs.push({f:c.dataset.f, i:c.dataset.i, w:c.dataset.w}); }
      else if (c.tagName === 'BR') t += '\n';
      else { if (t && !t.endsWith('\n')) t += '\n'; parcourir(c); }   // un paragraphe créé par le navigateur
    }
  };
  parcourir(el); pousse();
  if (typeof segs[0] === 'string') segs[0] = segs[0].replace(/^\s+/, '');
  if (typeof segs.at(-1) === 'string') segs[segs.length - 1] = segs.at(-1).replace(/\s+$/, '');
  return segs.filter(s => typeof s !== 'string' || s);
}
function ecrireEmo(el, segs) {
  el.replaceChildren(...segs.map(s => typeof s === 'string' ? document.createTextNode(s) : blocEmo(s)));
}
/* Pour l'affichage (blocs colorés) et pour un texte brut */
const emoHtml = segs => segs.map(s => typeof s === 'string' ? esc(s) : `<b style="--fc:${FAMK[s.f].c}">${esc(s.w)}</b>`).join('');
const emoTexte = segs => segs.map(s => typeof s === 'string' ? s : s.w).join('');
/* Pose un bloc au curseur (ou à la fin de la zone), suivi d'une espace où écrire ; sans toucher au clavier */
function poserBloc(el, e) {
  let r = qRange && el.contains(qRange.startContainer) ? qRange : null;
  if (!r) { r = document.createRange(); r.selectNodeContents(el); r.collapse(false); }
  r.deleteContents();
  const c = r.startContainer, veille = c.nodeType === 3 ? null : c.childNodes[r.startOffset - 1];   // le texte juste avant le point d'insertion
  const avant = c.nodeType === 3 ? c.textContent.slice(0, r.startOffset) : veille?.nodeType === 3 ? veille.textContent : '';
  const apres = document.createTextNode(' '), bloc = blocEmo(e);
  r.insertNode(apres); r.insertNode(bloc);
  if (/\S$/.test(avant)) bloc.before(document.createTextNode(' '));   // collé à un mot : on les sépare
  const n = document.createRange(); n.setStartAfter(apres); n.collapse(true);
  const s = getSelection(); if (document.activeElement === el) { s.removeAllRanges(); s.addRange(n); }
  qRange = n;
}
const dansEmo = (f, w) => [...document.querySelectorAll('#qEmo .bloc')].some(b => b.dataset.f === f && b.dataset.w === w);
/* Le répertoire du questionnaire : les familles, l'intensité, puis les mots ; un mot déjà posé est plein, et le toucher le retire */
function rendreRepQ() {
  const p = $('#qRep'); if (!p || p.hidden) return;
  const f = FAMK[qFam];
  p.innerHTML = `<div class="famgrid">${FAM.map(x => `<button type="button" class="fam${x.k === qFam ? ' on' : ''}" style="--fc:${x.c}" data-act="qFam" data-f="${x.k}">${x.n}</button>`).join('')}</div>
    <div class="seg" style="margin-top:8px">${INT.map(([k, n]) => `<button type="button" class="${qInt === k ? 'on' : ''}" data-act="qInt" data-i="${k}" aria-pressed="${qInt === k}">${n}</button>`).join('')}</div>
    <div class="chips" style="margin-top:8px">${f[qInt].map(w => `<button type="button" class="chip${dansEmo(qFam, w) ? ' on' : ''}" style="--fc:${f.c}" data-act="qMot" data-w="${esc(w)}" aria-pressed="${dansEmo(qFam, w)}">${esc(w)}</button>`).join('')}</div>`;
}
// le curseur de la zone Émotion est retenu : toucher un mot du répertoire n'a pas à le déplacer ni à fermer le clavier
document.addEventListener('selectionchange', () => {
  const el = $('#qEmo'), s = getSelection();
  if (el && s.rangeCount && el.contains(s.anchorNode)) qRange = s.getRangeAt(0).cloneRange();
});
for (const ev of ['pointerdown', 'mousedown']) document.addEventListener(ev, e => { if (e.target.closest?.('#qRep button')) e.preventDefault(); });
document.addEventListener('keydown', e => {   // Entrée : un retour à la ligne, sans paragraphe ni bloc de texte étranger
  if (e.key === 'Enter' && e.target.id === 'qEmo') { e.preventDefault(); document.execCommand('insertLineBreak'); }
});
document.addEventListener('paste', e => {      // un collage ne garde que le texte : ni couleur ni mise en forme d'ailleurs
  if (e.target.id !== 'qEmo') return;
  e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
});
document.addEventListener('input', e => {
  const el = e.target; if (el.id !== 'qEmo') return;
  if (!el.querySelector('.bloc') && !el.textContent) el.replaceChildren();   // vide : le texte d'aide revient
  rendreRepQ();
});

function openQuest(id) {
  if (lectureSeule()) return toast(MSG_LECTURE);
  const q = id ? dayQuests(getDay(cur)).find(x => x.id === id) : null;
  questId = q?.id || null;
  ed = {};   // suit la ville pendant la recherche GPS, comme pour une émotion
  qRange = null;
  const dlg = $('#entryDlg');
  const [qs, qe, qt, ql] = QUESTIONS_EMO.map(([k, champ, question]) => [k, champ, question]);
  const zone = ([k, champ, question]) => `<label class="label" for="${champ}" style="margin-top:12px">${esc(question)}</label>
      <textarea id="${champ}" rows="3" autocapitalize="sentences">${esc(q?.[k] || '')}</textarea>`;
  dlg.innerHTML = `
  <form method="dialog">
    <div class="dlg-h"><h2 id="entryTitle">${q ? 'Modifier le questionnaire' : 'Questionnaire'}</h2><button type="button" class="icon-btn" data-act="closeDlg" aria-label="Fermer">×</button></div>
    <div class="dlg-b">
      ${lieuFields(q?.time || (cur === today() ? nowTime() : '12:00'), q ? q.ville : villeParDefaut(), q?.lieu || '')}
      <label class="label" for="qNote" style="margin-top:12px">Ma note</label>
      <textarea id="qNote" rows="3" autocapitalize="sentences" placeholder="Une pensée, ce qui se passe en ce moment…">${esc(q?.note || '')}</textarea>
      ${zone(qs)}
      <div class="lien-ligne" style="margin-top:12px"><label class="label" for="qEmo" style="margin:0">${esc(qe[2])}</label>
        <button type="button" class="btn" data-act="qRep" aria-expanded="false" aria-controls="qRep" style="margin-left:auto">Répertoire des émotions</button></div>
      <div id="qRep" hidden style="margin:8px 0"></div>
      <div id="qEmo" class="champ-emo" contenteditable="true" role="textbox" aria-multiline="true" aria-label="${esc(qe[2])}" autocapitalize="sentences" data-ph="Écrivez, ou touchez le répertoire des émotions pour poser des mots"></div>
      ${zone(qt)}
      ${zone(ql)}
      <div class="err" id="qErr"></div>
    </div>
    <div class="dlg-f">
      ${q ? '<button type="button" class="btn danger" data-act="delQuest">Supprimer</button>' : ''}
      <button type="button" class="btn primary" data-act="saveQuest">Enregistrer</button>
    </div>
  </form>`;
  ecrireEmo($('#qEmo'), emoSegs(q?.emo));
  dlg.showModal();
  surlignerChamps();
  dlg.scrollTop = 0;
  if (!q && cur === today() && data.settings.geoloc) locate(false);
}

/* Les questionnaires du jour affiché, une ligne chacun : la note, puis les questions répondues, une par ligne */
function carteQuestionnaires(qs) {
  const ligne = (titre, html) => `<b>${esc(titre)}</b> ${html}`;
  const lignes = [...qs].sort((a, b) => a.time.localeCompare(b.time)).map(q => {
    const emo = emoSegs(q.emo);
    const txt = [q.note ? ligne('Note', esc(q.note)) : '',
      ...QUESTIONS_EMO.map(([k, , , court]) => k === 'emo' ? (emoVide(emo) ? '' : ligne(court, emoHtml(emo))) : q[k] ? ligne(court, esc(q[k])) : '')].filter(Boolean).join('\n');
    return `
    <li><button type="button" class="entry" style="--fc:var(--lav)" data-act="editQuest" data-id="${q.id}">
      <span class="edot"></span><span class="etxt">
      <span class="meta">${esc(q.time)}${where(q) ? ' · ' + esc(where(q)) : ''}</span>
      <span class="txt note-txt">${txt}</span></span>
    </button></li>`;
  }).join('');
  return `<section class="card">
    <div class="card-h"><h2>Mes questionnaires</h2><span class="count">${qs.length}</span></div>
    <ul class="entries">${lignes}</ul>
  </section>`;
}

const ACT_QUEST = {
  newQuest: () => openQuest(null),
  editQuest: t => openQuest(t.dataset.id),
  // le répertoire des émotions : s'ouvre et se referme sous le titre « Émotion »
  qRep: t => {
    const p = $('#qRep'); p.hidden = !p.hidden;
    t.setAttribute('aria-expanded', !p.hidden);
    rendreRepQ();
  },
  qFam: t => { qFam = t.dataset.f; rendreRepQ(); },
  qInt: t => { qInt = t.dataset.i; rendreRepQ(); },
  // un mot : posé au curseur en un seul bloc ; déjà posé, il est retiré (avec l'espace qui le suit)
  qMot: t => {
    const el = $('#qEmo'), w = t.dataset.w;
    const deja = [...el.querySelectorAll('.bloc')].find(b => b.dataset.f === qFam && b.dataset.w === w);
    if (deja) {   // l'espace qui suivait le bloc part avec lui, si le texte d'avant en a déjà une (ou n'existe pas)
      const apres = deja.nextSibling, avant = deja.previousSibling;
      if (apres?.nodeType === 3 && apres.textContent.startsWith(' ') && (!avant || (avant.nodeType === 3 && /\s$/.test(avant.textContent)))) apres.textContent = apres.textContent.slice(1);
      deja.remove();
    }
    else poserBloc(el, {f:qFam, i:qInt, w});
    rendreRepQ();
  },
  saveQuest: () => {
    const v = champ => $(champ).value.trim();
    const champs = {time:$('#eTime').value || nowTime(), ville:$('#eVille').value.trim(), lieu:$('#eLieu').value.trim(), note:v('#qNote'),
      sens:v('#qSens'), emo:lireEmo($('#qEmo')), tete:v('#qTete'), lien:v('#qLien')};
    if (!champs.note && !champs.sens && emoVide(champs.emo) && !champs.tete && !champs.lien) return $('#qErr').textContent = 'Écrivez dans au moins un des champs avant d’enregistrer.';
    for (const k of ['ville', 'lieu', 'note']) if (!champs[k]) delete champs[k];
    if (emoVide(champs.emo)) delete champs.emo;
    const d = ensureDay(cur); d.questionnaires ||= [];
    const q = d.questionnaires.find(x => x.id === questId);
    if (q) { for (const k of ['ville', 'lieu', 'note', 'emo']) delete q[k]; Object.assign(q, champs); } else d.questionnaires.push({id:uid(), ...champs});
    save(); $('#entryDlg').close(); render(); toast('Questionnaire enregistré');
  },
  delQuest: () => {
    if (!confirm('Supprimer ce questionnaire ?')) return;
    const d = ensureDay(cur); d.questionnaires = dayQuests(d).filter(x => x.id !== questId);
    if (!d.questionnaires.length) delete d.questionnaires;
    save(); $('#entryDlg').close(); render();
  },
};
