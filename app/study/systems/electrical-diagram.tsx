import Link from 'next/link';
import { database } from '../../../lib/database';
import { documentAccess } from '../../../lib/technical-documents';

const schematicPage = 1673;
const fcomRevisionHash = '705298895c324f6e615aad3462cc594fa5226d6afdb036c756206f468863455e';

const sides = [
  { generator: 'DC generator 1', bus: 'DC BUS 1', loads: 'Hot emergency battery bus, emergency and standby DC buses, utility bus 1, inverter 1, and the DC service bus.' },
  { generator: 'DC generator 2', bus: 'DC BUS 2', loads: 'Hot main battery bus, essential DC bus, utility bus 2, and inverter 2.' },
];

export default async function ElectricalDiagram({ aircraftId }: { aircraftId: bigint }) {
  const { learner, editor } = await documentAccess();
  const schematic = learner || editor ? await database().technical_document_aircraft.findFirst({
    where: {
      aircraft_id: aircraftId,
      technical_documents: {
        sha256: fcomRevisionHash, page_count: { gte: schematicPage }, archived_at: null,
        ...(editor ? {} : { learner_access: true }),
      },
    },
    select: { document_id: true },
  }) : null;

  return (
    <section className="panel electrical-diagram" aria-labelledby="normal-dc-title">
      <h2 id="normal-dc-title">Normal DC power</h2>
      <p>Follow each engine-driven generator to its main DC bus. Open a bus to see what it normally supplies.</p>
      <div className="electrical-paths">
        {sides.map(({ generator, bus, loads }) => (
          <div className="electrical-path" key={bus}>
            <div className="electrical-generator">{generator}</div>
            <span className="electrical-arrow" aria-hidden="true">↓</span>
            <details className="electrical-bus">
              <summary>{bus}</summary>
              <p>{loads}</p>
            </details>
          </div>
        ))}
      </div>
      <details className="electrical-tie">
        <summary>Bus tie contactor · open</summary>
        <p>With both engine-driven generators supplying their own buses, the open contactor keeps the two main DC circuits separate.</p>
      </details>
      <p className="study-reference">
        ATR 72-600 FCOM Rev 79.0 · DSC.24.2 §6.3 Normal Supply · printed page 29
        {schematic && <> · <Link href={'/study/documents/' + schematic.document_id + '?page=' + schematicPage}>Open verified schematic</Link></>}
      </p>
    </section>
  );
}
