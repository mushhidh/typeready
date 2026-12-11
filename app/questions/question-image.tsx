import { appPath } from '../../lib/app-path';
import { database } from '../../lib/database';

export default async function QuestionImage({ id }: { id: bigint }) {
  const [image] = await database().$queryRaw<{ question_id: bigint }[]>`SELECT question_id FROM question_images WHERE question_id = ${id}`;
  return image ? <img className="question-image" src={appPath('/questions/media/' + id)} alt="Figure accompanying this question" /> : null;
}
