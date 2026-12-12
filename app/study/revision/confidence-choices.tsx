'use client';

import { useState } from 'react';
import { useFormStatus } from 'react-dom';
import { Brain, CircleHelp, ShieldCheck } from 'lucide-react';

const choices = [
  { value: 'guessing', title: 'Guessing', Icon: CircleHelp },
  { value: 'unsure', title: 'Unsure', Icon: Brain },
  { value: 'confident', title: 'Confident', Icon: ShieldCheck },
];

export function ConfidenceChoices() {
  const { pending } = useFormStatus();
  const [missingAnswer, setMissingAnswer] = useState(false);
  return (
    <fieldset className="adaptive-confidence">
      <legend>How confident are you in your answer?</legend>
      <div>{choices.map(({ value, title, Icon }) => <button key={value} type="submit"
        name="confidence" value={value} data-confidence={value} disabled={pending}
        onClick={event => {
          const form = event.currentTarget.form;
          const answer = form?.querySelector<HTMLInputElement>('input[name="option"]');
          if (!form?.querySelector('input[name="option"]:checked')) {
            event.preventDefault();
            setMissingAnswer(true);
            answer?.focus();
          } else {
            setMissingAnswer(false);
          }
        }}>
        <Icon size={22} aria-hidden="true" /><span>{title}</span>
      </button>)}</div>
      {missingAnswer && <p role="alert">Select an answer before rating your confidence.</p>}
      {pending && <p role="status">Checking answer…</p>}
    </fieldset>
  );
}
