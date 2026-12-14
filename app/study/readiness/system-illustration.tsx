import { Fan, Flame, Fuel, Gauge, Headphones, Plane, Radio, SlidersHorizontal, Snowflake, Wind } from 'lucide-react';

const blades = [0, 60, 120, 180, 240, 300];
const markings = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];

export default function SystemIllustration({ system }: { system: string }) {
  const kind = /power plant|propeller|engine/i.test(system) ? 'propeller'
    : /electric/i.test(system) ? 'circuit'
      : /hydraulic/i.test(system) ? 'hydraulic'
        : /air condition|ventilation|pressuri/i.test(system) ? 'airflow'
        : /flight control|auto flight/i.test(system) ? 'controls'
        : /navigation|radar/i.test(system) ? 'radar'
          : /instrument|indicat|avionic/i.test(system) ? 'horizon'
            : /landing gear|brake/i.test(system) ? 'gear' : 'technical';
  const Icon = /fuel/i.test(system) ? Fuel : /fire/i.test(system) ? Flame
    : /ice|rain/i.test(system) ? Snowflake : /air conditioning|ventilation/i.test(system) ? Fan
      : /pressuri|oxygen/i.test(system) ? Wind : /flight control|auto flight/i.test(system) ? SlidersHorizontal
        : /communicat/i.test(system) ? Radio : /equipment/i.test(system) ? Headphones
          : /exam/i.test(system) ? Gauge : Plane;

  return (
    <svg className="dashboard-system-art" data-illustration={kind} viewBox="0 0 220 220" aria-hidden="true" focusable="false">
      <g className="hero-engraving" fill="none" stroke="currentColor">
        <circle cx="110" cy="110" r="102" opacity=".2" />
        <circle cx="110" cy="110" r="88" strokeDasharray="2 7" opacity=".6" />
        <circle cx="110" cy="110" r="67" opacity=".3" />
        {markings.map((angle) => <path key={angle} d={angle % 90 ? 'M110 13v5' : 'M110 4v18'} transform={'rotate(' + angle + ' 110 110)'} />)}
      </g>
      <circle className="hero-ring-light" cx="110" cy="110" r="76" pathLength="100" fill="none" strokeDasharray="11 39" />
      <g className="hero-diagram" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">
        {kind === 'airflow' && <>
          <defs><linearGradient id="hero-fan-blade" x2="1" y2="1"><stop stopColor="#e1fcff" /><stop offset="1" stopColor="#138597" /></linearGradient></defs>
          <path className="hero-current" d="M63 91a51 51 0 0 1 80-23m14 62a51 51 0 0 1-80 22" />
          <g className="hero-rotor">
            {[0, 90, 180, 270].map((angle) => <path key={angle}
              fill="url(#hero-fan-blade)" d="M104 108C85 93 92 70 113 73c15 2-11 15 3 32Z"
              transform={`rotate(${angle} 110 110)`} />)}
            <circle className="hero-hub" cx="110" cy="110" r="8" />
          </g>
        </>}
        {kind === 'controls' && <>
          <path d="M110 52 121 97 169 121v13l-49-12-3 26 15 12v6l-22-5-22 5v-6l15-12-3-26-49 12v-13l48-24Z" />
          <path className="hero-control-surface" d="m51 134 46-11v9l-46 11Zm118 0-46-11v9l46 11Z" />
        </>}
        {kind === 'propeller' && <>
          <g className="hero-rotor">
            {blades.map((angle) => <path className="hero-propeller-blade" key={angle}
              d="M103 97 C94 78 91 52 98 33 Q104 19 116 28 C125 36 120 64 115 96Z"
              transform={'rotate(' + angle + ' 110 110)'} />)}
          </g>
          <circle className="hero-hub" cx="110" cy="110" r="17" /><circle cx="110" cy="110" r="5" fill="currentColor" />
        </>}
        {kind === 'circuit' && <>
          <path d="M76 66H53v88h23m68 0h23V66h-23M76 154H53m114 0h-23M110 43v42m0 50v42M53 110h32m50 0h32M76 66v20h9m59-20v20h-9M76 154v-20h9m50 0h9v20" />
          <rect x="85" y="85" width="50" height="50" rx="5" />
          <path d="m114 94-13 18h11l-5 14 13-19h-10z" />
          <path className="hero-current" d="M76 66H53v88h23v-20h9m59 20h23V66h-23v20h-9" />
          {[[53,66],[167,66],[53,154],[167,154],[110,43],[110,177]].map(([x,y]) => <circle key={x+':'+y} cx={x} cy={y} r="3" fill="currentColor" />)}
        </>}
        {kind === 'hydraulic' && <>
          <g transform="rotate(-28 110 110)">
            <circle cx="44" cy="110" r="9" /><path d="M54 110h14m17-19V76H64m51 15V76h17" />
            <rect x="68" y="91" width="61" height="38" rx="5" />
            <path className="hero-current" d="M64 76h21v14m30 0V76h17" />
            <g className="hero-actuator"><path d="M104 102v16m0-8h56" /><circle cx="169" cy="110" r="9" /></g>
            <path d="M80 121h12m-12-22h12" opacity=".5" />
          </g>
        </>}
        {kind === 'radar' && <>
          <path d="M43 110h134m-67-67v134" opacity=".3" />
          <circle cx="110" cy="110" r="33" opacity=".55" />
          <g className="hero-sweep"><path className="hero-sweep-sector" d="M110 110 110 43 A67 67 0 0 1 153 59Z" /><path d="M110 110 153 59" /></g>
          <circle className="hero-radar-echo" cx="143" cy="88" r="3" fill="currentColor" />
          <circle cx="80" cy="133" r="2" fill="currentColor" />
        </>}
        {kind === 'horizon' && <>
          <circle className="hero-horizon-back" cx="110" cy="110" r="62" />
          <g className="hero-horizon-bank">
            <path className="hero-horizon-fill" d="M55 110a55 55 0 1 0 110 0Z" />
            <path d="M55 110h110m-72-18h34m-27-13h20m-27 49h34m-27 13h20" />
          </g>
          <path d="M72 110h23l6 7m47-7h-23l-6 7m-14-57 5-8 5 8" />
          <circle cx="110" cy="110" r="3" fill="currentColor" />
        </>}
        {kind === 'gear' && <>
          <path d="M53 64h114M63 64v10h94V64m-91 67h17" opacity=".6" />
          <circle cx="110" cy="74" r="5" />
          <path className="hero-gear-guide" d="M70 77a46 46 0 0 0 44 47" />
          <g className="hero-gear-leg">
            <path d="M105 82v39l5 11 5-11V82m-5 50v19m-20 0h40" />
            <rect className="hero-hub" x="83" y="140" width="15" height="30" rx="6" />
            <rect className="hero-hub" x="122" y="140" width="15" height="30" rx="6" />
          </g>
        </>}
        {kind === 'technical' && <g className="hero-technical-symbol">
          <Icon x="76" y="76" width="68" height="68" strokeWidth={1.25} />
          <path d="M66 55h14m-14 0v10m88-10h-14m14 0v10m-88 90h14m-14 0v-10m88 10h-14m14 0v-10" opacity=".6" />
        </g>}
      </g>
    </svg>
  );
}
