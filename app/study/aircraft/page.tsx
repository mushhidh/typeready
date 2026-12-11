import { selectedAircraft } from '../../../lib/aircraft';
import { database } from '../../../lib/database';
import { chooseAircraft } from './actions';

export default async function AircraftSelection() {
  const [current, variants] = await Promise.all([
    selectedAircraft(),
    database().aircraft_types.findMany({ orderBy: { name: 'asc' }, select: { code: true, name: true } }),
  ]);
  return (
    <main className="shell bank">
      <h1>Choose aircraft</h1>
      <form className="panel field-stack" action={chooseAircraft}>
        <label>Aircraft variant
          <select name="aircraft" defaultValue={current.code} required>
            {variants.map((variant) => <option key={variant.code} value={variant.code}>{variant.name}</option>)}
          </select>
        </label>
        <button className="button">Use this aircraft</button>
      </form>
    </main>
  );
}
