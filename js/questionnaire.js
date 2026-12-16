// Motus — Questionnaire de l'émotion (v55) : quatre questions, sous « + Noter une émotion »
'use strict';

/* ───────────── Questionnaire de l'émotion (v55) ─────────────
   Réservé à l'administrateur tant que la version est figée (`nouveaute(55)`, constantes.js) : les autres comptes ne le voient pas.
   Un bouton « + Questionnaire » sous « + Noter une émotion » (Quotidien) ouvre quatre questions à réponse libre. Chaque questionnaire est
   rangé dans la journée affichée (`jour.questionnaires` : [{id, time, sens, emo, tete, lien}]), dans le journal chiffré : il fait partie
   des sauvegardes. Il n'entre ni dans les envois au thérapeute ni dans les exports : ces choix restent à faire.
   Les questions, dans l'ordre : [clé enregistrée, id du champ, question, titre court affiché dans la liste]. */
const QUESTIONS_EMO = [
  ['sens', 'qSens', 'Sensations (ce qui se passe dans mon corps)', 'Sensations'],
  ['emo', 'qEmo', 'Émotion', 'Émotion'],
  ['tete', 'qTete', 'Qu’est-ce qui se passe dans ma tête ?', 'Dans ma tête'],
  ['lien', 'qLien', 'Lien avec le petit Cyprien', 'Le petit Cyprien'],
];
const dayQuests = d => d?.questionnaires || [];
let questId = null;

function openQuest(id) {
  if (lectureSeule()) return toast(MSG_LECTURE);
  const q = id ? dayQuests(getDay(cur)).find(x => x.id === id) : null;
  questId = q?.id || null;
  ed = {};
  const dlg = $('#entryDlg');
  dlg.innerHTML = `
  <form method="dialog">
    <div class="dlg-h"><h2 id="entryTitle">${q ? 'Modifier le questionnaire' : 'Questionnaire'}</h2><button type="button" class="icon-btn" data-act="closeDlg" aria-label="Fermer">×</button></div>
    <div class="dlg-b">
      <div class="row"><div style="flex:0 0 116px"><label class="label" for="eTime">Heure</label><input type="time" id="eTime" value="${esc(q?.time || (cur === today() ? nowTime() : '12:00'))}"></div></div>
      ${QUESTIONS_EMO.map(([k, champ, question]) => `<label class="label" for="${champ}" style="margin-top:12px">${esc(question)}</label>
      <textarea id="${champ}" rows="3" autocapitalize="sentences">${esc(q?.[k] || '')}</textarea>`).join('')}
      <div class="err" id="qErr"></div>
    </div>
    <div class="dlg-f">
      ${q ? '<button type="button" class="btn danger" data-act="delQuest">Supprimer</button>' : ''}
      <button type="button" class="btn primary" data-act="saveQuest">Enregistrer</button>
    </div>
  </form>`;
  dlg.showModal();
  surlignerChamps();
  dlg.scrollTop = 0;
}

/* Les questionnaires du jour affiché, une ligne chacun : les questions répondues, une par ligne */
function carteQuestionnaires(qs) {
  const lignes = [...qs].sort((a, b) => a.time.localeCompare(b.time)).map(q => `
    <li><button type="button" class="entry" style="--fc:var(--lav)" data-act="editQuest" data-id="${q.id}">
      <span class="edot"></span><span class="etxt">
      <span class="meta">${esc(q.time)}</span>
      <span class="txt note-txt">${QUESTIONS_EMO.filter(([k]) => q[k]).map(([k, , , court]) => `<b>${esc(court)}</b> ${esc(q[k])}`).join('\n')}</span></span>
    </button></li>`).join('');
  return `<section class="card">
    <div class="card-h"><h2>Mes questionnaires</h2><span class="count">${qs.length}</span></div>
    <ul class="entries">${lignes}</ul>
  </section>`;
}

const ACT_QUEST = {
  newQuest: () => openQuest(null),
  editQuest: t => openQuest(t.dataset.id),
  saveQuest: () => {
    const v = champ => $(champ).value.trim();
    const champs = {time:$('#eTime').value || nowTime(), sens:v('#qSens'), emo:v('#qEmo'), tete:v('#qTete'), lien:v('#qLien')};
    if (!QUESTIONS_EMO.some(([k]) => champs[k])) return $('#qErr').textContent = 'Répondez à au moins une question avant d’enregistrer.';
    const d = ensureDay(cur); d.questionnaires ||= [];
    const q = d.questionnaires.find(x => x.id === questId);
    if (q) Object.assign(q, champs); else d.questionnaires.push({id:uid(), ...champs});
    save(); $('#entryDlg').close(); render(); toast('Questionnaire enregistré');
  },
  delQuest: () => {
    if (!confirm('Supprimer ce questionnaire ?')) return;
    const d = ensureDay(cur); d.questionnaires = dayQuests(d).filter(x => x.id !== questId);
    if (!d.questionnaires.length) delete d.questionnaires;
    save(); $('#entryDlg').close(); render();
  },
};
