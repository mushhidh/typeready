import type { CSSProperties } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, CircleX } from 'lucide-react';

export default function StudyProgressCard({ total, correct, incorrect, details }: {
  total: number; correct: number; incorrect: number; details?: string;
}) {
  const studied = correct + incorrect;
  const complete = total ? Math.round(studied / total * 100) : 0;
  const stats = [
    { label: 'Studied', value: studied, Icon: BookOpen, tone: 'studied' },
    { label: 'Correct', value: correct, Icon: CheckCircle2, tone: 'correct' },
    { label: 'Incorrect', value: incorrect, Icon: CircleX, tone: 'incorrect' },
  ];
  return <section className="panel regulations-progress">
    <header><h2>Your Progress</h2>{details && total > 0 && <a href={details}>View details <ArrowRight size={16} aria-hidden="true" /></a>}</header>
    <div className="regulations-metrics">
      <div className="regulations-ring" style={{ '--percent': complete + '%' } as CSSProperties}
        role="img" aria-label={complete + '% complete'}><div><strong>{complete}%</strong><small>Complete</small></div></div>
      <div className="regulations-stats">{stats.map(({ label, value, Icon, tone }) => <div key={label} data-tone={tone}>
        <Icon size={22} aria-hidden="true" /><strong>{value}</strong><small>{label}</small>
      </div>)}</div>
    </div>
  </section>;
}
