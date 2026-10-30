// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import axe from 'axe-core';
import { buildSidebar } from '../src/ui/sidebar.ts';
import { fossilSheet, siteDetails, zoneDetails } from '../src/ui/panel.ts';
import { aboutContent } from '../src/ui/about.ts';
import { DEFAULT_STATE } from '../src/lib/hash.ts';
import { FOSSIL_BY_ID } from '../src/lib/fossils.ts';
import type { SiteProps, ZoneProps } from '../src/data.ts';

// jsdom n'implémente pas le rendu 2D : on neutralise l'avertissement.
HTMLCanvasElement.prototype.getContext = (() => null) as never;

const html = readFileSync(join(process.cwd(), 'index.html'), 'utf8');
const body = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>')).replace(/<script[\s\S]*?<\/script>/g, '');

async function violations(): Promise<string[]> {
  const res = await axe.run(document, {
    rules: { 'color-contrast': { enabled: false } }, // pas de calcul de styles dans jsdom
  });
  return res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

const site: SiteProps = {
  id: 'occ-1',
  ty: 'occurrence',
  nm: 'Falaises des Vaches Noires',
  cm: 'Villers-sur-Mer',
  dep: '14',
  fo: ['ammonites', 'belemnites'],
  tx: ['Quenstedtoceras', 'Hibolithes'],
  oc: 12,
  rel: 'haute',
  refs: [{ s: 'pbdb', l: 'Vaches Noires', u: 'https://paleobiodb.org/', li: 'CC BY 4.0' }],
  b: 165.3,
  t: 154.8,
  iv: 'Callovien – Oxfordien',
  n: 'j4D',
  d: 'Marnes de Dives',
  acc: "Statut du terrain inconnu.",
  sc: { ammonites: 100 },
  prot: undefined,
};

const zone: ZoneProps = { n: 'j4D', d: 'Marnes de Dives', dep: '14', p: 'jurassique', l: 'marne', e: 'inconnu', k: 'sedimentaire', b: 165.3, t: 161.5, s_ammonites: 70 };

describe('accessibilité de base (axe-core)', () => {
  beforeEach(() => {
    document.documentElement.lang = 'fr';
    document.title = 'Fossiles de France';
    document.body.innerHTML = body;
  });

  it('page et barre latérale', async () => {
    buildSidebar(document.getElementById('sidebar')!, {
      getState: () => DEFAULT_STATE,
      update: () => undefined,
      departements: [{ code: '14', nom: 'Calvados' }],
      withZones: new Set(['14']),
      openSheet: () => undefined,
    });
    expect(await violations()).toEqual([]);
  });

  it('panneau de site', async () => {
    const panel = document.getElementById('panel')!;
    panel.hidden = false;
    document.getElementById('panel-content')!.replaceChildren(...siteDetails(site, 'ammonites'));
    expect(await violations()).toEqual([]);
  });

  it('panneau de zone avec protection', async () => {
    const panel = document.getElementById('panel')!;
    panel.hidden = false;
    document
      .getElementById('panel-content')!
      .replaceChildren(...zoneDetails(zone, { nm: 'Réserve X', ty: 'Réserve naturelle nationale', url: 'https://inpn.mnhn.fr/', geo: 1 }, 'ammonites', 'Calvados'));
    expect(await violations()).toEqual([]);
  });

  it('fiche fossile et sources', async () => {
    const panel = document.getElementById('panel')!;
    panel.hidden = false;
    document.getElementById('panel-content')!.replaceChildren(...fossilSheet(FOSSIL_BY_ID.trilobites, { sites: 3, zones: 10 }));
    document.getElementById('about-content')!.replaceChildren(...aboutContent(null, []));
    expect(await violations()).toEqual([]);
  });
});
