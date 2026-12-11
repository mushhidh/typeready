import { Brain, CircleHelp, ShieldCheck } from 'lucide-react';

const choices = [
  { value: 'guessing', title: 'Guessing', Icon: CircleHelp },
  { value: 'unsure', title: 'Unsure', Icon: Brain },
  { value: 'confident', title: 'Confident', Icon: ShieldCheck },
];

export function ConfidenceChoices({ required = false, selected }: { required?: boolean; selected?: string | null }) {
  return (
    <fieldset className="adaptive-confidence">
      <legend>How confident are you in your answer?{!required && ' (optional)'}</legend>
      <div>{choices.map(({ value, title, Icon }) => <label key={value} data-confidence={value}>
        <input type="radio" name="confidence" value={value} required={required} defaultChecked={selected === value} />
        <Icon size={22} aria-hidden="true" /><span>{title}</span>
      </label>)}</div>
    </fieldset>
  );
}
