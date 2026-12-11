import type { QuestionProgress } from '../../../lib/learning-progress';
import { knowledgeStatus } from '../../../lib/adaptive-learning';
import { estimatedRetention, studyPriority } from '../../../lib/study-priority';

const dateTime = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi' });
const formattedDate = (value: Date | null) => value ? dateTime.format(new Date(value)) : '—';

export function KnowledgeProfile({ question }: { question: QuestionProgress }) {
  const retention = estimatedRetention(question);
  const priority = studyPriority(question);
  return (
    <details className="knowledge-profile">
      <summary>Question profile · {knowledgeStatus(question)}</summary>
      <dl>
        <dt>Total attempts</dt><dd>{question.attempts}</dd>
        <dt>Correct / incorrect</dt><dd>{question.attempts - question.misses} / {question.misses}</dd>
        <dt>Spaced correct streak</dt><dd>{question.streak}</dd>
        <dt>Average response time</dt><dd>{question.slowSeconds === null ? '—' : Math.round(question.slowSeconds) + ' sec'}</dd>
        <dt>Last confidence</dt><dd>{question.lastConfidence ?? '—'}</dd>
        <dt>Mastery</dt><dd>{Math.round(question.mastery * 100)}%</dd>
        <dt>Estimated retention</dt><dd>{retention === null ? '—' : retention + '%'}</dd>
        <dt>Last attempted</dt><dd>{formattedDate(question.lastAttempt)}</dd>
        <dt>Next review</dt><dd>{question.due ? 'Due now' : formattedDate(question.dueAt)}</dd>
        <dt>Revision priority</dt><dd>{!question.attempts ? 'New' : priority >= 50 ? 'High' : priority >= 34 || question.due ? 'Medium' : 'Low'}</dd>
      </dl>
    </details>
  );
}
