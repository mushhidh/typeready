import Link from 'next/link';
import { appPath } from '../../../../lib/app-path';

const atrTour = 'https://www.atr-aircraft.com/cockpit-tour/';

export default function CockpitTour() {
  return (
    <main className="shell bank">
      <Link href="/study/systems">Back to aircraft systems</Link>
      <h1>ATR virtual cockpit tour</h1>
      <p>Drag to look around. Download the tour to use it away from TypeReady.</p>
      <p><a className="button" href={appPath('/study/systems/cockpit-tour/download')}>Download offline tour</a></p>
      <p>Save the HTML file and open it in a browser that supports local HTML files.</p>
      <iframe
        className="document-viewer cockpit-tour-viewer"
        src={appPath('/atr-cockpit/TypeReady-ATR-cockpit-offline.html')}
        title="ATR virtual cockpit panorama"
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        allowFullScreen
      />
      <nav className="study-links" aria-label="Cockpit tour links">
        <a href={atrTour} target="_blank" rel="noopener noreferrer">Open on ATR’s website ↗</a>
      </nav>
    </main>
  );
}
