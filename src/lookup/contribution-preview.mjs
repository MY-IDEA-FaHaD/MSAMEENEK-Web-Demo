/**
 * Wsh contribution disclosure preview.
 *
 * Synthetic fixtures only. This module has no persistence, network, or
 * submission capability. The acknowledgement is only for this local demo;
 * it is not legal consent from a phone-number owner or a real contributor.
 */

const EXAMPLES = Object.freeze({
  'fictional-cafe': Object.freeze({
    exampleId: 'fictional-cafe',
    phoneNumber: '+12025550127',
    displayLabel: 'مقهى تجريبي غير حقيقي',
    purpose: 'إظهار كيفية مراجعة اسم عرض قبل إضافته إلى تجربة «وش مسمّينك؟».',
    sourceDescription: 'بيانات اصطناعية داخل نموذج مسمّينك فقط',
  }),
  'fictional-support': Object.freeze({
    exampleId: 'fictional-support',
    phoneNumber: '+12025550128',
    displayLabel: 'خدمة دعم افتراضية',
    purpose: 'إظهار المعلومات التي يجب شرحها للمستخدم قبل أي مشاركة مستقبلية.',
    sourceDescription: 'بيانات اصطناعية داخل نموذج مسمّينك فقط',
  }),
});

export const CONTRIBUTION_PREVIEW_EXAMPLES = Object.freeze(
  Object.values(EXAMPLES).map(example => Object.freeze({
    exampleId: example.exampleId,
    label: example.displayLabel,
  })),
);

export function buildContributionPreview({
  exampleId,
  previewAcknowledged = false,
} = {}) {
  const example = EXAMPLES[exampleId];
  if (!example) {
    return Object.freeze({ status: 'invalid_example' });
  }

  if (previewAcknowledged !== true) {
    return Object.freeze({ status: 'acknowledgement_required' });
  }

  return Object.freeze({
    status: 'preview_only',
    previewOnly: true,
    submitted: false,
    stored: false,
    transmitted: false,
    fields: Object.freeze({
      phoneNumber: example.phoneNumber,
      displayLabel: example.displayLabel,
      purpose: example.purpose,
      sourceDescription: example.sourceDescription,
    }),
    disclosure: 'هذه معاينة محلية ببيانات خيالية. لم يتم إرسال أي بيانات أو حفظها.',
    legalBoundary: 'إقرار مشاهدة المعاينة ليس موافقة قانونية من صاحب الرقم ولا يثبت وجود مسوغ نظامي لمشاركة بيانات شخص آخر.',
  });
}
