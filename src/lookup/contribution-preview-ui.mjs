import {
  buildContributionPreview,
  CONTRIBUTION_PREVIEW_EXAMPLES,
} from './contribution-preview.mjs';

const select = document.querySelector('#contributionExample');
const acknowledgement = document.querySelector('#contributionPreviewAcknowledged');
const previewButton = document.querySelector('#showContributionPreview');
const output = document.querySelector('#contributionPreviewResult');

function appendRow(container, label, value) {
  const row = document.createElement('div');
  row.className = 'contribution-preview-row';

  const heading = document.createElement('span');
  heading.textContent = label;

  const detail = document.createElement('strong');
  detail.textContent = value;

  row.append(heading, detail);
  container.append(row);
}

function showMessage(message, kind = 'info') {
  output.replaceChildren();
  output.hidden = false;

  const paragraph = document.createElement('p');
  paragraph.className = 'contribution-preview-message ' + kind;
  paragraph.textContent = message;
  output.append(paragraph);
}

function renderPreview(preview) {
  output.replaceChildren();
  output.hidden = false;

  if (preview.status === 'invalid_example') {
    showMessage('اختر عينة تجريبية من القائمة.', 'warning');
    return;
  }

  if (preview.status === 'acknowledgement_required') {
    showMessage('يرجى تأكيد فهمك أن هذه محاكاة محلية فقط قبل عرض الملخص.', 'warning');
    return;
  }

  const heading = document.createElement('h3');
  heading.textContent = 'ملخص الإفصاح في هذه المحاكاة';
  output.append(heading);

  appendRow(output, 'الرقم الخيالي المستهدف', preview.fields.phoneNumber);
  appendRow(output, 'اسم العرض الافتراضي', preview.fields.displayLabel);
  appendRow(output, 'الغرض الموضح', preview.fields.purpose);
  appendRow(output, 'مصدر بيانات العينة', preview.fields.sourceDescription);

  const state = document.createElement('p');
  state.className = 'contribution-preview-message success';
  state.textContent = preview.disclosure;
  output.append(state);

  const boundary = document.createElement('p');
  boundary.className = 'contribution-preview-message warning';
  boundary.textContent = preview.legalBoundary;
  output.append(boundary);

  const status = document.createElement('p');
  status.className = 'contribution-preview-status';
  status.textContent = 'الحالة التقنية: لم يُرسل شيء · لم يُحفظ شيء · لا يوجد اتصال بخادم.';
  output.append(status);
}

if (select && acknowledgement && previewButton && output) {
  for (const example of CONTRIBUTION_PREVIEW_EXAMPLES) {
    const option = document.createElement('option');
    option.value = example.exampleId;
    option.textContent = example.label;
    select.append(option);
  }

  previewButton.addEventListener('click', () => {
    const preview = buildContributionPreview({
      exampleId: select.value,
      previewAcknowledged: acknowledgement.checked,
    });
    renderPreview(preview);
  });
}

window.WshContributionPreview = Object.freeze({
  reset() {
    if (select) select.selectedIndex = 0;
    if (acknowledgement) acknowledgement.checked = false;
    if (output) {
      output.replaceChildren();
      output.hidden = true;
    }
  },
});
