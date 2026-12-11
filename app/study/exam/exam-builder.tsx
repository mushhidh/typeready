'use client';

import { useState } from 'react';
import { examTimeLabel, examTypes, maxExamQuestions, passingScores } from '../../../lib/exam-options';
import { startExam } from './actions';

type System = { id: string; name: string; count: number };

export default function ExamBuilder({ systems, weakCount, incorrectCount }: {
  systems: System[]; weakCount: number; incorrectCount: number;
}) {
  const bankSize = systems.reduce((sum, system) => sum + system.count, 0);
  const [type, setType] = useState<(typeof examTypes)[number]['id']>('all');
  const [subjects, setSubjects] = useState<string[]>([]);
  const [count, setCount] = useState(Math.min(50, bankSize));
  const [minutes, setMinutes] = useState(60);
  const [passing, setPassing] = useState(80);
  const [preview, setPreview] = useState(false);
  const available = type === 'selected' ? systems.filter((system) => subjects.includes(system.id)).reduce((sum, system) => sum + system.count, 0)
    : type === 'weak' ? weakCount : type === 'incorrect' ? incorrectCount : bankSize;
  const max = Math.min(available, maxExamQuestions);
  const valid = Number.isInteger(count) && count >= 1 && count <= max;
  const mode = examTypes.find((item) => item.id === type)?.label;
  const required = Math.ceil(count * passing / 100);
  const changeType = (value: typeof type) => {
    setType(value);
    if (value === 'recurrent') { setCount(Math.min(50, bankSize)); setMinutes(60); setPassing(80); }
    if (value === 'interview') { setCount(Math.min(25, bankSize)); setMinutes(30); setPassing(75); }
    if (value === 'weak' && weakCount) setCount(Math.min(count || 1, weakCount));
    if (value === 'incorrect' && incorrectCount) setCount(Math.min(count || 1, incorrectCount));
  };

  return (
    <form action={startExam} className="experience-card exam-builder" onChange={() => setPreview(false)}>
      <fieldset className="exam-type-list">
        <legend>Examination type</legend>
        {examTypes.map(({ id, label }) => (
          <label key={id}><input type="radio" name="type" value={id} checked={id === type} onChange={() => changeType(id)} /> {label}</label>
        ))}
      </fieldset>
      {type === 'selected' && <fieldset className="exam-type-list">
        <legend>Aircraft systems</legend>
        {systems.map((system) => (
          <label key={system.id}><input type="checkbox" name="subject" value={system.id} checked={subjects.includes(system.id)}
            onChange={(event) => setSubjects(event.target.checked ? [...subjects, system.id] : subjects.filter((id) => id !== system.id))} />
            {system.name} · {system.count}
          </label>
        ))}
      </fieldset>}
      <fieldset className="exam-options">
        <legend>Number of questions</legend>
        <div className="chip-options">
          {[25, 50, 100, 150].map((size) => <button key={size} type="button" disabled={size > max}
            aria-pressed={count === size} onClick={() => { setCount(size); setPreview(false); }}>{size}</button>)}
        </div>
        <label className="exam-count">Custom count
          <input type="number" name="count" value={count || ''} onChange={(event) => setCount(Number(event.target.value))} min={1} max={Math.max(1, max)} required />
        </label>
      </fieldset>
      <fieldset className="exam-options">
        <legend>Time limit</legend>
        <div className="chip-options">
          {[30, 60, 90, 0].map((time) => <label key={time}>
            <input type="radio" name="minutes" value={time} checked={minutes === time} onChange={() => setMinutes(time)} />
            <span>{examTimeLabel(time)}</span>
          </label>)}
        </div>
      </fieldset>
      <fieldset className="exam-options">
        <legend>Passing score</legend>
        <div className="chip-options">
          {passingScores.map((score) => <label key={score}>
            <input type="radio" name="passing" value={score} checked={passing === score} onChange={() => setPassing(score)} />
            <span>{score}%</span>
          </label>)}
        </div>
      </fieldset>
      <div className="exam-summary" aria-live="polite">
        <strong>{preview ? 'Examination preview' : 'Examination summary'}</strong>
        <p>{mode} · {count || 0} questions</p>
        <p>{examTimeLabel(minutes)} · {passing}% passing score</p>
        <p>{valid ? required + (required === 1 ? ' correct answer required to pass.' : ' correct answers required to pass.') : available ? available + ' eligible questions available.' : 'No eligible questions for this selection.'}</p>
      </div>
      {preview ? <button className="button experience-primary" type="submit" disabled={!valid}>Start examination</button>
        : <button className="button experience-primary" type="button" disabled={!valid} onClick={() => setPreview(true)}>Preview examination</button>}
    </form>
  );
}
