import type { Rule } from '../types';

/**
 * EU MDR Article 87 vigilance rule pack. Declarative data, no logic.
 * Deadlines are in Article 87(3) to (5) of Regulation (EU) 2017/745.
 * See docs/SPEC.md §4.6.
 */
export const euMdrRules: Rule[] = [
  {
    id: 'EU_87_2DAY',
    jurisdiction: 'EU',
    label: '2-day report, serious public health threat',
    citation: 'Art. 87(4)',
    days: 2,
    dayType: 'calendar',
    appliesWhen: { kind: 'fact', fact: 'serious_public_health_threat', equals: true },
    authority: 'conservative',
    category: 'report',
  },
  {
    id: 'EU_87_10DAY',
    jurisdiction: 'EU',
    label: '10-day report, death or unanticipated serious deterioration',
    citation: 'Art. 87(5)',
    days: 10,
    dayType: 'calendar',
    appliesWhen: {
      kind: 'any',
      of: [
        { kind: 'fact', fact: 'outcome', equals: 'death' },
        { kind: 'fact', fact: 'unanticipated_serious_deterioration', equals: true },
      ],
    },
    authority: 'determined',
    category: 'report',
  },
  {
    id: 'EU_87_15DAY',
    jurisdiction: 'EU',
    label: '15-day report, serious incident',
    citation: 'Art. 87(3)',
    days: 15,
    dayType: 'calendar',
    appliesWhen: {
      kind: 'any',
      of: [
        { kind: 'fact-in', fact: 'outcome', values: ['serious_injury', 'malfunction'] },
        { kind: 'fact', fact: 'device_malfunction', equals: true },
      ],
    },
    authority: 'determined',
    category: 'report',
  },
];
