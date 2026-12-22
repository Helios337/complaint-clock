import type { Rule } from '../types';

/**
 * US FDA rule pack. 21 CFR 803 and 806. Declarative data, no logic.
 * See docs/SPEC.md §4.6.
 */
export const usFdaRules: Rule[] = [
  {
    id: 'US_803_53_WORKDAY',
    jurisdiction: 'US',
    label: '5-day report, remedial action to prevent risk of substantial harm',
    citation: '21 CFR 803.53',
    days: 5,
    dayType: 'workday',
    appliesWhen: { kind: 'fact', fact: 'remedial_action_required', equals: true },
    authority: 'conservative',
    category: 'report',
  },
  {
    id: 'US_803_50_CALENDAR',
    jurisdiction: 'US',
    label: '30-day report, death, serious injury or device malfunction',
    citation: '21 CFR 803.50',
    days: 30,
    dayType: 'calendar',
    appliesWhen: {
      kind: 'any',
      of: [
        { kind: 'fact-in', fact: 'outcome', values: ['death', 'serious_injury'] },
        { kind: 'fact', fact: 'device_malfunction', equals: true },
      ],
    },
    authority: 'determined',
    category: 'report',
  },
  {
    id: 'US_803_56_SUPPLEMENTAL',
    jurisdiction: 'US',
    label: '30-day supplemental report on new information',
    citation: '21 CFR 803.56',
    days: 30,
    dayType: 'calendar',
    appliesWhen: { kind: 'always' },
    authority: 'determined',
    category: 'supplemental',
    basis: 'new_information',
  },
  {
    id: 'US_806_10_WORKDAY',
    jurisdiction: 'US',
    label: '10 work-day report, correction or removal to prevent harm',
    citation: '21 CFR 806.10',
    days: 10,
    dayType: 'workday',
    appliesWhen: {
      kind: 'all',
      of: [
        { kind: 'fact', fact: 'remedial_action_required', equals: true },
        { kind: 'fact', fact: 'correction_or_removal_planned', equals: true },
      ],
    },
    authority: 'determined',
    category: 'correction_removal',
  },
];
