import Link from 'next/link';
import { notFound } from 'next/navigation';
import { database } from '../../../lib/database';
import { isLocalEditor } from '../../../lib/local-access';
import { addAircraftCatalogEntry } from './actions';

const notices: Record<string, string> = {
  saved: 'Aircraft catalog updated.',
  invalid: 'Check the name, code, and parent selection.',
  unchanged: 'Check the supplied fields and choose a name or code that is not already in use.',
};

export default async function AircraftAdmin({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  if (!(await isLocalEditor())) notFound();
  const db = database();
  const [manufacturers, families, variants] = await Promise.all([
    db.aircraft_manufacturers.findMany({ orderBy: { name: 'asc' } }),
    db.aircraft_families.findMany({ orderBy: { name: 'asc' }, include: { aircraft_manufacturers: true } }),
    db.aircraft_types.findMany({ orderBy: { name: 'asc' }, include: { subjects: { orderBy: { name: 'asc' } } } }),
  ]);
  const { notice } = await searchParams;
  return (
    <main className="shell bank">
      <nav className="study-links" aria-label="Aircraft administration">
        <Link href="/questions">Question bank</Link>
        <Link href="/admin/taxonomy">Subtopics and concepts</Link>
      </nav>
      <h1>Aircraft management</h1>
      {notice && Object.hasOwn(notices, notice) && <p className="panel" role="status">{notices[notice]}</p>}
      <div className="progress-grid">
        <form className="panel field-stack" action={addAircraftCatalogEntry}>
          <input type="hidden" name="kind" value="manufacturer" />
          <h2>Manufacturer</h2>
          <label>Name<input name="name" required maxLength={100} /></label>
          <button className="button">Add manufacturer</button>
        </form>
        <form className="panel field-stack" action={addAircraftCatalogEntry}>
          <input type="hidden" name="kind" value="family" />
          <h2>Aircraft family</h2>
          <label>Manufacturer<select name="parent" required>{manufacturers.map((entry) =>
            <option key={String(entry.id)} value={String(entry.id)}>{entry.name}</option>)}</select></label>
          <label>Name<input name="name" required maxLength={100} /></label>
          <button className="button">Add family</button>
        </form>
        <form className="panel field-stack" action={addAircraftCatalogEntry}>
          <input type="hidden" name="kind" value="variant" />
          <h2>Aircraft variant</h2>
          <label>Family<select name="parent" required>{families.map((entry) =>
            <option key={String(entry.id)} value={String(entry.id)}>{entry.aircraft_manufacturers.name} · {entry.name}</option>)}</select></label>
          <label>Name<input name="name" required maxLength={100} /></label>
          <label>Code<input name="code" required maxLength={40} /></label>
          <button className="button">Add variant</button>
        </form>
        <form className="panel field-stack" action={addAircraftCatalogEntry}>
          <input type="hidden" name="kind" value="system" />
          <h2>Aircraft system</h2>
          <label>Variant<select name="parent" required>{variants.map((entry) =>
            <option key={String(entry.id)} value={String(entry.id)}>{entry.name}</option>)}</select></label>
          <label>Name<input name="name" required maxLength={100} /></label>
          <button className="button">Add system</button>
        </form>
      </div>
      <section className="study-history">
        <h2>Aircraft variants</h2>
        <ul className="progress-grid">
          {variants.map((variant) => (
            <li className="panel" key={variant.code}>
              <h3>{variant.name}</h3>
              <p>{variant.subjects.length} systems</p>
              {variant.subjects.length > 0 && <ul>{variant.subjects.map((system) => <li key={String(system.id)}>{system.name}</li>)}</ul>}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
