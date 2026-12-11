'use client';

import { useState } from 'react';
import { questionTypes } from '../../../lib/question-bank';
import { createQuestion } from './actions';

type System = { id: string; name: string; topics: { id: string; name: string; concepts: { id: string; name: string }[] }[] };
type Aircraft = { id: string; name: string; systems: System[] };

export default function NewQuestionEditor({ aircraft, selected }: { aircraft: Aircraft[]; selected: string }) {
  const [type, setType] = useState('single');
  const [primary, setPrimary] = useState('');
  const [topic, setTopic] = useState('');
  const [count, setCount] = useState(4);
  const active = aircraft.find((entry) => entry.id === selected);
  const system = active?.systems.find((entry) => entry.id === primary);
  const levels = ['Unrated', 'Easy', 'Easy+', 'Medium', 'Hard', 'Expert'];

  return <form action={createQuestion} className="experience-card tools-form">
    <fieldset className="field-stack">
      <legend>Aircraft applicability</legend>
      <label>{active?.name ?? 'Aircraft'} · primary system<select name="system" required value={primary}
        onChange={(event) => { setPrimary(event.target.value); setTopic(''); }}>
        <option value="">Select system</option>
        {active?.systems.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
      </select></label>
      {aircraft.filter((entry) => entry.id !== selected && entry.systems.length).map((entry) =>
        <label key={entry.id}>{entry.name}<select name="system"><option value="">Not applicable</option>
          {entry.systems.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>)}
    </fieldset>
    <label>Subtopic<select name="subtopic" value={topic} onChange={(event) => setTopic(event.target.value)}>
      <option value="">Unclassified</option>{system?.topics.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
    </select></label>
    <label>Concept<select key={topic} name="concept"><option value="">Unclassified</option>
      {system?.topics.find((entry) => entry.id === topic)?.concepts.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
    </select></label>
    <label>Question ID (optional)<input name="code" maxLength={40} pattern="[A-Za-z0-9_\-]+" placeholder="ELE-001" /></label>
    <label>Difficulty<select name="difficulty" defaultValue="3">
      {levels.map((label, index) => <option value={index} key={label}>{label}</option>)}
    </select></label>
    <label>Technical importance<select name="importance" defaultValue="3">
      <option value="3">Normal</option><option value="4">High</option><option value="5">Critical</option>
    </select></label>
    <label>Question type<select name="type" value={type} onChange={(event) => setType(event.target.value)}>
      {Object.entries(questionTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select></label>
    <label>Question<textarea name="prompt" rows={4} required maxLength={2000} /></label>
    <fieldset className="field-stack" key={type}>
      <legend>Answer options · mark the correct {type === 'multiple' ? 'answers' : 'answer'}</legend>
      {Array.from({ length: type === 'true_false' ? 2 : count }, (_, index) => <div className="bank-option" key={index}>
        <label><span>{String.fromCharCode(65 + index)}</span>
          {type === 'true_false' ? <span>{index === 0 ? 'True' : 'False'}</span> : <input name="option" maxLength={2000} required={index < 2} aria-label={'Option ' + String.fromCharCode(65 + index)} />}
        </label>
        <label><input type={type === 'multiple' ? 'checkbox' : 'radio'} name="correct" value={index} required={type !== 'multiple'} />Correct</label>
      </div>)}
      {type !== 'true_false' && count < 8 && <button type="button" className="button secondary-button" onClick={() => setCount(count + 1)}>Add option</button>}
    </fieldset>
    <label>Answer explanation<textarea name="explanation" rows={4} maxLength={6000} /></label>
    <label>Source reference<input name="reference" maxLength={2000} placeholder="Document, revision, chapter, section or page" /></label>
    <label>Question image<input name="image" type="file" accept="image/png,image/jpeg,image/webp" required={type === 'image'} /></label>
    <p className="muted">PNG, JPEG or WebP up to 512 KB. Link verified manual pages after saving the draft.</p>
    <button className="button">Create question draft</button>
  </form>;
}
