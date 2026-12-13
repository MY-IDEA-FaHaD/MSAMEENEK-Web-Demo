import { createWshLookupDemo, DEMO_LOOKUP_EXAMPLES, getDemoBadgesForLabel } from './demo-provider.mjs';
import { searchNameDemo, NAME_SEARCH_DEMO_EXAMPLES } from './name-search-demo.mjs';

const lookup = createWshLookupDemo();
const resultPanel = document.querySelector('#searchResult');
const searchInput = document.querySelector('#searchInput');
let latestRequest = 0;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/gu, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function showState(title, description, symbol) {
  resultPanel.innerHTML =
    '<div class="empty-state lookup-state">' +
      '<span aria-hidden="true">' + symbol + '</span>' +
      '<b>' + escapeHtml(title) + '</b>' +
      '<p>' + escapeHtml(description) + '</p>' +
    '</div>';
}

function formatDate(value) {
  if (!value) return 'غير متاح';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'غير متاح';
  return new Intl.DateTimeFormat('ar-SA-u-ca-gregory', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

function maskPhone(phoneNumber) {
  return '•••• ' + phoneNumber.slice(-4);
}

function renderSyntheticBadges(phoneNumber, displayLabel) {
  const badges = getDemoBadgesForLabel(phoneNumber, displayLabel);
  if (!badges.length) return '';
  const items = badges.map(badge =>
    '<div class="lookup-demo-badge">' +
      '<b>' + escapeHtml(badge.label) + ' — ' + escapeHtml(badge.type) + '</b>' +
      '<span>المصدر: ' + escapeHtml(badge.source) + '</span>' +
      '<small>الحدود: ' + escapeHtml(badge.limit) + '</small>' +
    '</div>'
  ).join('');
  return '<div class="lookup-demo-badges" aria-label="أوسمة توضيحية اصطناعية">' +
    '<strong>أوسمة توضيحية اصطناعية — للمعاينة المحلية فقط</strong>' + items +
    '<small>هذه عينات اصطناعية وليست هوية مؤكدة أو تقييماً رسمياً لصاحب الرقم.</small>' +
  '</div>';
}

function renderResults(result, phoneNumber) {
  const cards = result.results.map(item =>
    '<article class="lookup-result-item">' +
      '<div class="lookup-result-heading">' +
        '<b>' + escapeHtml(item.displayLabel) + '</b>' +
        '<span class="label demo-label">عينة اصطناعية</span>' +
      '</div>' +
      '<div class="lookup-result-meta">' +
        '<span>المساهمات المستقلة</span><strong>' +
          Number(item.independentContributionCount).toLocaleString('ar-SA') +
        '</strong>' +
        '<span>آخر تحديث في العينة</span><strong>' +
          escapeHtml(formatDate(item.lastContributionAt)) +
        '</strong>' +
      '</div>' +
      renderSyntheticBadges(phoneNumber, item.displayLabel) +
    '</article>'
  ).join('');

  resultPanel.innerHTML =
    '<div class="lookup-results-heading">' +
      '<div><span class="kicker">نتيجة محاكاة محلية</span>' +
      '<h2>عينة لرقم ' + escapeHtml(maskPhone(phoneNumber)) + '</h2></div>' +
      '<span class="label demo-label">بيانات مصطنعة</span>' +
    '</div>' +
    '<div class="lookup-result-list">' + cards + '</div>' +
    '<div class="notice info lookup-note"><b>كيف تقرأ هذه النتيجة؟</b> ' +
      'المعروض أسماء عرض افتراضية ومساهمات اصطناعية داخل المتصفح فقط. ' +
      'عدد المساهمات لا يثبت صحة الاسم ولا هوية صاحب الرقم أو علاقته بأحد. ' +
      'لا توجد في هذه النسخة درجة موثوقية معتمدة، ولم يُرسل الرقم إلى خادم أو قاعدة بيانات.' +
    '</div>';
}

export async function renderWshLookupDemo(rawValue, mode = 'number') {
  const requestId = ++latestRequest;

  if (mode === 'name') {
    const result = searchNameDemo(rawValue);
    if (requestId !== latestRequest) return;
    if (result.status === 'invalid_input') {
      showState('أدخل اسمًا صالحًا', 'اكتب حرفين على الأقل وحتى 60 حرفًا. البحث محلي بعينات خيالية فقط.', '!');
      return;
    }
    if (result.status === 'no_data') {
      showState('لا توجد عينة مطابقة', 'لا توجد نتيجة لهذا الاسم داخل مجموعة الاختبار الاصطناعية. هذا لا يعني عدم وجوده في الواقع.', '⌕');
      return;
    }
    const cards = result.results.map(item =>
      '<article class="lookup-result-item">' +
        '<div class="lookup-result-heading"><b>' + escapeHtml(item.displayLabel) + '</b>' +
        '<span class="label demo-label">عينة اصطناعية</span></div>' +
        '<div class="lookup-result-meta"><span>رقم الاختبار</span><strong dir="ltr">' +
        escapeHtml(maskPhone(item.phoneNumber)) + '</strong></div></article>'
    ).join('');
    resultPanel.innerHTML =
      '<div class="lookup-results-heading"><div><span class="kicker">بحث اسم محلي</span>' +
      '<h2>نتائج مطابقة للعينة</h2></div><span class="label demo-label">بيانات خيالية</span></div>' +
      '<div class="lookup-result-list">' + cards + '</div>' +
      '<div class="notice info lookup-note">هذه أسماء عرض اصطناعية ثابتة داخل النموذج. الأرقام مرتبطة بعينات الاختبار فقط، ولا يوجد دليل أسماء حقيقي أو استعلام إلى خادم.</div>';
    return;
  }

  showState('جارٍ تجهيز المعاينة', 'تتم المعالجة محليًا داخل المتصفح.', '◌');

  const result = await lookup.lookup(rawValue);
  if (requestId !== latestRequest) return;

  switch (result.status) {
    case 'invalid_input':
      showState(
        'تحقق من صيغة الرقم',
        'أدخل رقمًا صحيحًا بصيغة دولية أو بصيغة جوال سعودي مدعومة. لم يتم إرسال أي شيء.',
        '!',
      );
      break;

    case 'results':
      renderResults(result, result.results.length ? normalizeForDisplay(rawValue) : '');
      break;

    case 'insufficient_data':
      showState(
        'البيانات غير كافية لعرض اسم',
        'لم تبلغ العينة حدّ المساهمات المستقلة التجريبي، لذلك أخفينا التسمية. حد الثلاثة هنا للاختبار فقط وليس سياسة إطلاق معتمدة.',
        '◌',
      );
      break;

    case 'no_data':
      showState(
        'لا توجد عينة لهذا الرقم',
        'لا توجد مساهمات مقبولة لهذا الرقم داخل مجموعة الاختبار فقط. هذا لا يعني عدم وجود أسماء له في الواقع.',
        '⌕',
      );
      break;

    case 'unavailable':
      showState(
        'تعذّر مصدر العينة',
        'فشل مصدر الاختبار الاصطناعي في هذا السيناريو. لم يحدث اتصال بخدمة خارجية.',
        '!',
      );
      break;

    default:
      showState('تعذّر عرض النتيجة', 'حالة غير متوقعة في نموذج الاختبار.', '!');
  }
}

function normalizeForDisplay(rawValue) {
  const western = String(rawValue).replace(/[٠-٩۰-۹]/gu, digit => {
    const code = digit.codePointAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  }).replace(/[\s().-]/gu, '');

  if (western.startsWith('05') && /^05\d{8}$/u.test(western)) {
    return '+966' + western.slice(1);
  }
  if (western.startsWith('5') && /^5\d{8}$/u.test(western)) {
    return '+966' + western;
  }
  if (western.startsWith('9665') && /^9665\d{8}$/u.test(western)) {
    return '+' + western;
  }
  if (western.startsWith('00')) return '+' + western.slice(2);
  return western.startsWith('+') ? western : '+' + western;
}

window.WshLookupDemo = Object.freeze({
  render: renderWshLookupDemo,
  reset() {
    latestRequest += 1;
    if (searchInput) searchInput.value = '';
    if (resultPanel) showState('ابدأ البحث', 'ستظهر هنا بطاقة نتيجة توضيحية بعد إدخال عبارة البحث.', '⌕');
  },
});

document.querySelectorAll('[data-lookup-example]').forEach(button => {
  button.addEventListener('click', () => {
    document.querySelector('[data-search-mode="number"]')?.click();
    searchInput.value = button.dataset.lookupExample;
    const form = document.querySelector('#searchForm');
    if (typeof form.requestSubmit === 'function') {
      form.requestSubmit();
    } else {
      window.WshLookupDemo.render(searchInput.value, 'number');
    }
  });
});

// Keep the fixture labels visible in the UI as examples; all are reserved fictional numbers.
document.querySelectorAll('[data-lookup-example-label]').forEach((element, index) => {
  element.textContent = DEMO_LOOKUP_EXAMPLES[index]?.label ?? element.textContent;
});

document.querySelectorAll('[data-name-example]').forEach((button, index) => {
  const example = NAME_SEARCH_DEMO_EXAMPLES[index];
  if (!example) return;
  button.textContent = example.label;
  button.dataset.nameExample = example.value;
  button.addEventListener('click', () => {
    document.querySelector('[data-search-mode="name"]')?.click();
    searchInput.value = example.value;
    const form = document.querySelector('#searchForm');
    if (typeof form?.requestSubmit === 'function') form.requestSubmit();
    else void renderWshLookupDemo(searchInput.value, 'name');
  });
});
