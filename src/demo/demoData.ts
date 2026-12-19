/**
 * Example data for trying the app and for the screenshots: invented sites, templates and reports, in the language the
 * app is using, with photos drawn by scripts/make-sample-images.mjs. Every record is marked as an example, left out
 * of the full export and removable with one action. The Finnish and English sets have the same records, states,
 * counts and times, only translated.
 */
import type { ReportService } from '../services/reportService';
import type { Language } from '../i18n';
import type { TemplateDraft } from '../domain/templates';
import type { FieldValues, Observation, ObservationStatus, ReportLocation } from '../domain/reports';
import { localTimestamp } from '../domain/time';
import { SAMPLE_IMAGES, type SampleImage } from './sampleImages';
import { uuidv7 } from '../domain/ids';

/** Local time `daysAgo` days before `now` at hh:mm, in the device's time zone. */
export function demoTime(now: Date, daysAgo: number, hh: number, mm: number): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hh, mm, 0);
  return localTimestamp(d);
}

function templates(fi: boolean): Record<'fire' | 'property' | 'pump', TemplateDraft> {
  const okAttentionFault = (prefix: string) => [
    { id: `${prefix}-ok`, label: fi ? 'Kunnossa' : 'OK', tone: 'ok' as const },
    { id: `${prefix}-attention`, label: fi ? 'Korjattavaa' : 'Needs attention', tone: 'attention' as const },
    { id: `${prefix}-fault`, label: fi ? 'Vakava puute' : 'Serious defect', tone: 'fault' as const },
  ];
  return {
    fire: {
      name: fi ? 'Paloturvallisuustarkastus' : 'Fire safety check',
      description: fi ? 'Alkusammuttimet, poistumistiet ja merkinnät.' : 'Extinguishers, exits and signs.',
      fields: [
        { id: 'f-result', type: 'choice', label: fi ? 'Kokonaistilanne' : 'Overall result', required: true, options: okAttentionFault('o') },
        { id: 'f-exits', type: 'checkbox', label: fi ? 'Poistumistiet vapaina' : 'Exits clear', required: false },
        { id: 'f-signs', type: 'checkbox', label: fi ? 'Opasteet valaistu' : 'Exit signs lit', required: false },
        { id: 'f-extinguishers', type: 'number', label: fi ? 'Tarkastetut sammuttimet' : 'Extinguishers checked', required: false, decimals: 0, unit: fi ? 'kpl' : 'pcs', min: '0' },
        { id: 'f-photos', type: 'photos', label: fi ? 'Kuvat' : 'Photos', required: false, maxPhotos: 10 },
      ],
    },
    property: {
      name: fi ? 'Kiinteistökatselmus' : 'Property inspection',
      description: fi ? 'Katto, julkisivu ja rakenteet.' : 'Roof, facade and structures.',
      fields: [
        { id: 'f-roof', type: 'choice', label: fi ? 'Katto ja kattokaivot' : 'Roof and roof drains', required: true, options: okAttentionFault('o-roof') },
        { id: 'f-facade', type: 'choice', label: fi ? 'Julkisivu' : 'Facade', required: true, options: okAttentionFault('o-facade') },
        { id: 'f-people', type: 'number', label: fi ? 'Henkilöitä työmaalla' : 'People on site', required: false, decimals: 0, min: '0' },
        { id: 'f-protection', type: 'checkbox', label: fi ? 'Putoamissuojaukset paikallaan' : 'Fall protection in place', required: false },
        { id: 'f-summary', type: 'multiline', label: fi ? 'Yhteenveto' : 'Summary', required: false },
        { id: 'f-photos', type: 'photos', label: fi ? 'Kuvat' : 'Photos', required: false, maxPhotos: 10 },
      ],
    },
    pump: {
      name: fi ? 'Pumppuhuolto' : 'Pump service',
      description: fi ? 'Sprinkleri- ja paineenkorotuspumput.' : 'Sprinkler and booster pumps.',
      fields: [
        { id: 'f-device', type: 'text', label: fi ? 'Laite' : 'Equipment', required: true },
        { id: 'f-work', type: 'multiline', label: fi ? 'Tehdyt työt' : 'Work done', required: true },
        { id: 'f-pressure', type: 'number', label: fi ? 'Paine' : 'Pressure', required: false, unit: 'bar', decimals: 1, min: '0', max: '25' },
        {
          id: 'f-result',
          type: 'choice',
          label: fi ? 'Lopputulos' : 'Result',
          required: true,
          options: [
            { id: 'o-working', label: fi ? 'Toimii' : 'Working', tone: 'ok' },
            { id: 'o-followup', label: fi ? 'Vaatii jatkotoimia' : 'Follow-up needed', tone: 'attention' },
            { id: 'o-out', label: fi ? 'Pois käytöstä' : 'Out of service', tone: 'fault' },
          ],
        },
        { id: 'f-photos', type: 'photos', label: fi ? 'Kuvat' : 'Photos', required: false, maxPhotos: 10 },
      ],
    },
  };
}

interface DemoReport {
  template: 'fire' | 'property' | 'pump';
  site: number;
  title: string;
  daysAgo: number;
  time: [number, number];
  completeAfterMinutes: number | null;
  values: FieldValues;
  observations: { text: string; status: ObservationStatus; photo?: SampleImage }[];
  fieldPhotos: SampleImage[];
  location: Omit<ReportLocation, 'capturedAt'> | null;
}

function content(fi: boolean) {
  const sites = [
    {
      name: fi ? 'Asunto Oy Koivurinne' : 'Birch Hill Housing Company',
      customer: fi ? 'Isännöinti Esimerkki Oy' : 'Example Property Management Ltd',
      address: fi ? 'Koivukuja 4, 33100 Tampere' : 'Koivukuja 4, 33100 Tampere, Finland',
      contactName: 'Maija Virtanen',
      contactPhone: '+358 40 000 0001',
      notes: fi ? 'Avaimet huoltoyhtiöltä. Ullakolle pääsee B-portaasta.' : 'Keys from the maintenance company. The attic is reached from staircase B.',
    },
    {
      name: fi ? 'Pohjoisportin logistiikkakeskus' : 'Northgate Logistics Centre',
      customer: fi ? 'Pohjoisportin Logistiikka Oy' : 'Northgate Logistics Ltd',
      address: fi ? 'Varastotie 8, 01510 Vantaa' : 'Varastotie 8, 01510 Vantaa, Finland',
      contactName: 'Juha Mäkinen',
      contactPhone: '+358 40 000 0002',
      notes: fi ? 'Ilmoittaudu vartijalle portilla 2.' : 'Report to the guard at gate 2.',
    },
    {
      name: fi ? 'Rantakoulun peruskorjaus' : 'Riverside School renovation',
      customer: fi ? 'Esimerkkikaupungin tilapalvelut' : 'Example City Facility Services',
      address: fi ? 'Rantatie 3, 40100 Jyväskylä' : 'Rantatie 3, 40100 Jyväskylä, Finland',
      contactName: 'Laura Nieminen',
      contactPhone: '+358 40 000 0003',
      notes: '',
    },
  ];
  const reports: DemoReport[] = [
    {
      template: 'property',
      site: 0,
      title: fi ? 'Syyskatselmus, Koivurinne' : 'Autumn inspection, Birch Hill',
      daysAgo: 0,
      time: [9, 40],
      completeAfterMinutes: null,
      values: { 'f-roof': 'o-roof-fault', 'f-facade': 'o-facade-ok' },
      observations: [
        { text: fi ? 'Pohjoispuolen kattokaivo on tukossa lehdistä.' : 'The roof drain on the north side is blocked by leaves.', status: 'fault', photo: 'roofDrain' },
        { text: fi ? 'Julkisivun saumat ehjät.' : 'Facade joints intact.', status: 'ok' },
      ],
      fieldPhotos: ['facade'],
      location: { latitude: 61.4978, longitude: 23.761, accuracyM: 8 },
    },
    {
      template: 'fire',
      site: 0,
      title: fi ? 'Paloturvallisuus, B-porras' : 'Fire safety, staircase B',
      daysAgo: 2,
      time: [13, 15],
      completeAfterMinutes: 35,
      values: { 'f-result': 'o-attention', 'f-exits': true, 'f-signs': true, 'f-extinguishers': '6' },
      observations: [
        { text: fi ? 'B-portaan sammuttimen tarkastusmerkintä vanhentunut 11/2026.' : 'Extinguisher in staircase B: inspection tag expired 11/2026.', status: 'attention', photo: 'extinguisher' },
        { text: fi ? 'Turvavalaistus toimii kaikissa kerroksissa.' : 'Emergency lighting works on all floors.', status: 'ok' },
      ],
      fieldPhotos: ['exitSign'],
      location: { latitude: 61.4979, longitude: 23.7608, accuracyM: 12 },
    },
    {
      template: 'pump',
      site: 1,
      title: fi ? 'Sprinkleripumpun vuosihuolto' : 'Sprinkler pump annual service',
      daysAgo: 1,
      time: [10, 5],
      completeAfterMinutes: 80,
      values: {
        'f-device': fi ? 'Sprinkleripumppu P2' : 'Sprinkler pump P2',
        'f-work': fi
          ? 'Tiivisteet vaihdettu, koekäyttö 15 min, paine tarkistettu.'
          : 'Seals replaced, 15-minute test run, pressure checked.',
        'f-pressure': '7.5',
        'f-result': 'o-working',
      },
      observations: [],
      fieldPhotos: ['pressureGauge'],
      location: null,
    },
    {
      template: 'property',
      site: 1,
      title: fi ? 'Sähköpääkeskuksen tarkastus' : 'Main switchboard check',
      daysAgo: 1,
      time: [14, 30],
      completeAfterMinutes: null,
      values: { 'f-roof': 'o-roof-ok' },
      observations: [
        { text: fi ? 'Pääkeskuksen ovi ei sulkeudu; varoituskyltti paikallaan.' : 'The main switchboard door does not close; warning sign in place.', status: 'attention', photo: 'electricalPanel' },
      ],
      fieldPhotos: [],
      location: null,
    },
    {
      template: 'property',
      site: 2,
      title: fi ? 'Viikkotarkastus 50' : 'Weekly inspection, week 50',
      daysAgo: 5,
      time: [8, 20],
      completeAfterMinutes: 50,
      values: {
        'f-roof': 'o-roof-ok',
        'f-facade': 'o-facade-attention',
        'f-people': '14',
        'f-protection': false,
        'f-summary': fi
          ? 'Kellarin seinän halkeamaa seurataan. Putoamissuojaus asennettava ennen seuraavaa työvaihetta.'
          : 'The crack in the basement wall is being monitored. Fall protection must be installed before the next work phase.',
      },
      observations: [
        { text: fi ? 'Kellarin seinässä noin 30 cm halkeama; seurataan.' : 'Crack in the basement wall, about 30 cm long; monitor.', status: 'attention' },
        { text: fi ? 'Putoamissuojaus puuttuu 2. kerroksen porrasaukosta.' : 'Fall protection missing at the stair opening on level 2.', status: 'fault' },
      ],
      fieldPhotos: ['wallCrack'],
      location: { latitude: 62.2416, longitude: 25.7473, accuracyM: 6 },
    },
  ];
  return { sites, reports };
}

/** Adds the example data in `language`. The clock is set back so that the records carry their example times. */
export async function loadExampleData(
  service: ReportService,
  language: Language,
  now: Date = new Date(),
  setClock?: (d: Date | null) => void,
): Promise<void> {
  const fi = language === 'fi';
  const repo = service.repo;
  const tpl = templates(fi);
  const data = content(fi);
  const templateIds: Record<string, string> = {};
  const atTime = (ts: string) => setClock?.(new Date(Date.parse(ts)));
  try {
    atTime(demoTime(now, 14, 8, 0));
    for (const key of Object.keys(tpl) as (keyof typeof tpl)[]) {
      templateIds[key] = (await repo.createTemplate(tpl[key], { example: true })).id;
    }
    const siteIds: string[] = [];
    for (const s of data.sites) {
      siteIds.push((await repo.createSite(s, { example: true })).id);
    }
    // Oldest first, so that the ids follow the times.
    const ordered = [...data.reports].sort((a, b) => b.daysAgo - a.daysAgo || a.time[0] - b.time[0]);
    for (const d of ordered) {
      const created = demoTime(now, d.daysAgo, d.time[0], d.time[1]);
      atTime(created);
      const observations: Observation[] = d.observations.map((o, i) => ({
        id: uuidv7(Date.parse(created) + i),
        text: o.text,
        status: o.status,
        createdAt: demoTime(now, d.daysAgo, d.time[0], d.time[1] + 5 + i * 4),
      }));
      const report = await repo.createReport({
        templateId: templateIds[d.template],
        siteId: siteIds[d.site],
        title: d.title,
        values: d.values,
        observations,
        example: true,
      });
      for (const [i, name] of d.fieldPhotos.entries()) {
        const stored = await service.media.importBase64(SAMPLE_IMAGES[name]);
        await repo.addPhoto({ ...stored, reportId: report.id, owner: { kind: 'field', id: 'f-photos' }, caption: '', source: 'example', createdAt: demoTime(now, d.daysAgo, d.time[0], d.time[1] + 2 + i) });
      }
      for (const [i, o] of d.observations.entries()) {
        if (o.photo) {
          const stored = await service.media.importBase64(SAMPLE_IMAGES[o.photo]);
          await repo.addPhoto({ ...stored, reportId: report.id, owner: { kind: 'observation', id: observations[i].id }, caption: '', source: 'example', createdAt: observations[i].createdAt });
        }
      }
      if (d.location) {
        await repo.updateDraft(report.id, {
          location: { ...d.location, capturedAt: demoTime(now, d.daysAgo, d.time[0], d.time[1] + 1) },
        });
      }
      if (d.completeAfterMinutes !== null) {
        atTime(demoTime(now, d.daysAgo, d.time[0], d.time[1] + d.completeAfterMinutes));
        await repo.completeReport(report.id);
      }
    }
  } finally {
    setClock?.(null);
  }
}
