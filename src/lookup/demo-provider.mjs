import { createCallerNameLookup } from './caller-name-lookup.mjs';

/**
 * Synthetic-only fixtures for the browser prototype.
 * The sample numbers use the North American fictional 555-01xx range.
 * Nothing is fetched, stored, or transmitted.
 */
const createContributions = (prefix, displayLabel, count, firstDay) =>
  Array.from({ length: count }, (_, index) => ({
    contributionId: prefix + '-submission-' + (index + 1),
    contributorKey: prefix + '-contributor-' + (index + 1),
    displayLabel,
    moderationStatus: 'approved',
    createdAt: '2026-12-' + String(firstDay + index).padStart(2, '0') + 'T10:00:00.000Z',
  }));

const fixtures = new Map([
  [
    '+12025550123',
    [
      ...createContributions('support', 'خدمة العملاء التجريبية', 4, 1),
      ...createContributions('store', 'متجر افتراضي', 3, 2),
    ],
  ],
  [
    '+12025550124',
    createContributions('limited', 'تسمية لا تظهر قبل اكتمال الحد', 2, 3),
  ],
  ['+12025550125', []],
]);

export const DEMO_LOOKUP_EXAMPLES = Object.freeze([
  Object.freeze({ label: 'نتائج مجمّعة', phoneNumber: '+12025550123' }),
  Object.freeze({ label: 'بيانات غير كافية', phoneNumber: '+12025550124' }),
  Object.freeze({ label: 'لا توجد بيانات', phoneNumber: '+12025550125' }),
  Object.freeze({ label: 'تعذّر المصدر', phoneNumber: '+12025550126' }),
]);

export function createWshLookupDemo() {
  const provider = {
    async findContributionsByPhone(phoneNumber) {
      if (phoneNumber === '+12025550126') {
        throw new Error('Synthetic provider failure.');
      }
      return fixtures.get(phoneNumber) ?? [];
    },
  };

  // Three is a prototype fixture threshold only, not an approved production policy.
  return createCallerNameLookup({
    provider,
    minimumIndependentContributions: 3,
    maximumResults: 5,
  });
}

/**
 * Synthetic explanatory badges for the local preview only.
 * These labels are not a confidence score, identity assertion, or official rating.
 * Keep contributor identifiers out of this exported, display-only data.
 */
export const DEMO_LOOKUP_BADGES = Object.freeze({
  '+12025550123': Object.freeze({
    'خدمة العملاء التجريبية': Object.freeze([
      Object.freeze({
        type: 'تكرار داخل العينة',
        label: 'اسم عرض متكرر في العينة',
        source: 'مساهمات اصطناعية محلية ضمن مجموعة الاختبار',
        limit: 'التكرار داخل هذه العينة لا يثبت صحة الاسم أو هوية صاحب الرقم.',
      }),
    ]),
    'متجر افتراضي': Object.freeze([
      Object.freeze({
        type: 'مصدر المساهمة',
        label: 'مصدر مساهمة تجريبي',
        source: 'مصدر محاكاة محلي، وليس جهة أو قاعدة بيانات حقيقية',
        limit: 'لا يثبت الوسم أن جهة حقيقية تملك الرقم أو ترتبط به.',
      }),
    ]),
  }),
});

export function getDemoBadgesForLabel(phoneNumber, displayLabel) {
  const badges = DEMO_LOOKUP_BADGES[phoneNumber]?.[displayLabel] ?? [];
  return badges.map(badge => Object.freeze({
    type: badge.type,
    label: badge.label,
    source: badge.source,
    limit: badge.limit,
    synthetic: true,
  }));
}
