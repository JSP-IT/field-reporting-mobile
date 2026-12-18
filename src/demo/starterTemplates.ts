/**
 * The templates a new installation starts with, in the language the app has at its first start. They are ordinary
 * templates: the user can change, archive or delete them.
 */
import type { TemplateDraft } from '../domain/templates';
import type { Language } from '../i18n';

export function starterTemplates(language: Language): TemplateDraft[] {
  const fi = language === 'fi';
  return [
    {
      name: fi ? 'Työmaatarkastus' : 'Site inspection',
      description: fi
        ? 'Yleinen tarkastus: kulkureitit, siisteys, suojaukset ja havaitut puutteet.'
        : 'General inspection: access routes, housekeeping, protection and defects found.',
      fields: [
        {
          id: 'f-overall',
          type: 'choice',
          label: fi ? 'Yleistilanne' : 'Overall condition',
          required: true,
          options: [
            { id: 'o-ok', label: fi ? 'Kunnossa' : 'OK', tone: 'ok' },
            { id: 'o-attention', label: fi ? 'Korjattavaa' : 'Needs attention', tone: 'attention' },
            { id: 'o-fault', label: fi ? 'Vakava puute' : 'Serious defect', tone: 'fault' },
          ],
        },
        { id: 'f-routes', type: 'checkbox', label: fi ? 'Kulkureitit vapaina' : 'Access routes clear', required: false },
        {
          id: 'f-protection',
          type: 'checkbox',
          label: fi ? 'Putoamissuojaukset paikallaan' : 'Fall protection in place',
          required: false,
        },
        { id: 'f-people', type: 'number', label: fi ? 'Henkilöitä työmaalla' : 'People on site', required: false, decimals: 0, min: '0' },
        { id: 'f-notes', type: 'multiline', label: fi ? 'Huomiot' : 'Notes', required: false },
        { id: 'f-photos', type: 'photos', label: fi ? 'Kuvat' : 'Photos', required: false, maxPhotos: 10 },
      ],
    },
    {
      name: fi ? 'Huoltokäynti' : 'Service visit',
      description: fi
        ? 'Laitteen huolto tai korjaus: tehdyt työt, mittaukset ja jatkotoimet.'
        : 'Equipment service or repair: work done, measurements and follow-up.',
      fields: [
        { id: 'f-device', type: 'text', label: fi ? 'Laite' : 'Equipment', required: true },
        { id: 'f-work', type: 'multiline', label: fi ? 'Tehdyt työt' : 'Work done', required: true },
        {
          id: 'f-pressure',
          type: 'number',
          label: fi ? 'Paine' : 'Pressure',
          required: false,
          unit: 'bar',
          decimals: 1,
          min: '0',
          max: '25',
        },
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
  ];
}
