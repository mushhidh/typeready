import { parseId } from '../../../lib/atr';
import { selectedAircraft } from '../../../lib/aircraft';
import { database } from '../../../lib/database';
import { questionContent } from '../../../lib/question-content';
import { validOptions } from '../../../lib/question-bank';
import { studyLearner } from '../../../lib/study-learner';

export async function GET(request: Request) {
  await studyLearner();
  const query = new URL(request.url).searchParams;
  const db = database();
  const variant = parseId(query.get('aircraft'));
  const aircraft = (variant ? await db.aircraft_types.findUnique({ where: { id: variant } }) : null) ?? await selectedAircraft();
  const system = parseId(query.get('system'));
  const assignments = await db.question_applicability.findMany({
    where: { aircraft_id: aircraft.id, subject_id: system ?? undefined, questions: { status: 'published' } },
    select: { subjects: { select: { name: true } }, questions: { include: { answer_options: { orderBy: { id: 'asc' } } } } },
    take: 501, orderBy: { question_id: 'asc' },
  });
  if (assignments.length > 500) return new Response('Select one aircraft system before downloading this bank.', { status: 413 });
  const ids = assignments.filter(({ questions }) => questions.question_type === 'image').map(({ questions }) => questions.id);
  const images = ids.length ? await db.$queryRaw<{ question_id: bigint; content_type: string; bytes: Uint8Array }[]>`
    SELECT question_id, content_type, bytes FROM question_images WHERE question_id = ANY(${ids}::bigint[])
  ` : [];
  const media = new Map(images.map((item) => [item.question_id, 'data:' + item.content_type + ';base64,' + Buffer.from(item.bytes).toString('base64')] as const));
  const bank = assignments.map(({ subjects, questions }) => ({
    ...questionContent(questions), system: subjects.name, image: media.get(questions.id),
  })).filter((item) => validOptions(item.type ?? 'single', item.options) && (item.type !== 'image' || item.image));
  if (!bank.length) return new Response('There are no published questions for this selection.', { status: 404 });
  const data = JSON.stringify({ aircraft: aircraft.name, bank, storageKey: 'typeready-pack-' + aircraft.id + '-' + (system ?? 'all') })
    .replaceAll('<', '\\u003c');
  return new Response(`<!doctype html>
<html lang="en">
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>TypeReady offline study</title>
<style>
body{margin:0;padding:1rem;font:1rem system-ui;color:#24282c;background:#f7f7f5}
main{max-width:42rem;margin:auto}label{display:block;background:#fff;border:1px solid #d8e1e3;border-radius:.65rem;margin:.45rem 0;padding:.65rem}
button{font:inherit;padding:.6rem .8rem;margin:.25rem;border:1px solid #0f5c63;border-radius:.55rem;background:#e2f3f7;color:#0f5c63}
img{max-width:100%;max-height:24rem}output{display:block;white-space:pre-wrap;margin:1rem 0}
</style>
<main>
<h1>TypeReady offline study</h1><p id="aircraft"></p><p aria-live="polite" id="position"></p>
<p>Answers stay in this browser when local file storage is available.</p>
<h2 id="prompt"></h2><img id="figure" alt="Question figure" hidden>
<form id="answers"><div id="choices"></div><button type="submit">Check answer</button></form>
<output id="result"></output>
<button id="previous" type="button">Previous</button><button id="next" type="button">Next</button>
</main>
<script type="application/json" id="pack">${data}</script>
<script>
const {aircraft,bank,storageKey} = JSON.parse(document.getElementById('pack').textContent);
const get = (id) => document.getElementById(id);
let index = 0;
let history = {};
try { const saved = JSON.parse(localStorage.getItem(storageKey) || '{}'); index = saved.index || 0; history = saved.history || {}; } catch {}
index = Math.min(Math.max(0, index), bank.length - 1);
function save() { try { localStorage.setItem(storageKey, JSON.stringify({index,history})); } catch {} }
function key(q) { return q.options[0].id + ':' + (q.knowledgeVersion || 0); }
function feedback(q, selected) {
  const correct = q.options.filter(o => o.correct);
  const matched = selected.length === correct.length && correct.every(o => selected.includes(o.id));
  get('result').textContent = [matched ? 'Correct.' : 'Incorrect.', 'Correct: ' + correct.map(o=>o.text).join(' / '), q.explanation, q.reference].filter(Boolean).join('\\n');
}
function show() {
  const q=bank[index];
  get('aircraft').textContent=aircraft+' · '+q.system;
  get('position').textContent='Question '+(index+1)+' of '+bank.length+(q.type==='multiple'?' · Select all that apply':'');
  get('prompt').textContent=q.prompt;
  const image=get('figure'); image.hidden=!q.image;
  if (q.image) image.src=q.image; else image.removeAttribute('src');
  get('result').textContent='';
  const selected=history[key(q)] || [];
  get('choices').replaceChildren(...q.options.map(o=>{
    const label=document.createElement('label');
    const input=document.createElement('input');
    input.type=q.type==='multiple'?'checkbox':'radio'; input.name='option'; input.value=o.id; input.checked=selected.includes(o.id);
    label.append(input,' '+o.text); return label;
  }));
  if (selected.length) feedback(q,selected);
  get('previous').disabled=index===0; get('next').disabled=index===bank.length-1;
}
get('answers').addEventListener('submit',event=>{
  event.preventDefault(); const selected=new FormData(event.currentTarget).getAll('option');
  if(!selected.length){ get('result').textContent='Select an answer.';return; }
  const q=bank[index]; history[key(q)]=selected; feedback(q,selected); save();
});
get('previous').onclick=()=>{if(index>0){index--;save();show();}};
get('next').onclick=()=>{if(index<bank.length-1){index++;save();show();}};
show();
</script></html>`, { headers: {
    'Content-Type': 'text/html; charset=utf-8', 'Content-Disposition': 'attachment; filename="TypeReady-question-bank.html"',
    'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
  } });
}
