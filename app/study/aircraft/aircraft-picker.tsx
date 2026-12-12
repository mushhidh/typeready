import { selectedAircraft } from '../../../lib/aircraft';
import { database } from '../../../lib/database';
import { chooseAircraft } from './actions';

export default async function AircraftPicker({ profile = false }: { profile?: boolean }) {
  const [current, variants] = await Promise.all([
    selectedAircraft(),
    database().aircraft_types.findMany({ orderBy: { name: 'asc' }, select: { code: true, name: true } }),
  ]);
  return <form className="panel field-stack" action={chooseAircraft}>
    {profile && <input type="hidden" name="returnTo" value="profile" />}
    <label>{profile ? 'Select my aircraft' : 'Aircraft variant'}
      <select name="aircraft" defaultValue={current.code} required>
        {variants.map(variant => <option key={variant.code} value={variant.code}>{variant.name}</option>)}
      </select>
    </label>
    <button className="button">{profile ? 'Save aircraft' : 'Use this aircraft'}</button>
  </form>;
}
