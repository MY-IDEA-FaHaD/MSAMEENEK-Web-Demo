import {
  addRecentWhatsAppChat,
  buildWhatsAppClickToChatUrl,
  normalizeWhatsAppPhoneNumber,
  removeRecentWhatsAppChat,
} from './direct-chat.mjs';

const form = document.getElementById('whatsappDirectChatForm');
const numberInput = document.getElementById('whatsappDirectChatNumber');
const countryCodeSelect = document.getElementById('whatsappCountryCode');
const status = document.getElementById('whatsappDirectChatStatus');
const recentList = document.getElementById('whatsappRecentList');
const clearButton = document.getElementById('clearWhatsAppRecent');

if (form && numberInput && countryCodeSelect && status && recentList && clearButton) {
  let recentChats = [];

  function showStatus(message, link = null, kind = 'info') {
    status.replaceChildren();
    status.className = `app-feedback whatsapp-status${kind === 'warning' ? ' warning' : ''}`;
    status.append(document.createTextNode(message));

    if (link) {
      const anchor = document.createElement('a');
      anchor.href = link;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.textContent = 'متابعة فتح WhatsApp';
      anchor.className = 'whatsapp-fallback-link';
      status.append(document.createTextNode(' '), anchor);
    }
    status.hidden = false;
  }

  function formatTimestamp(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'وقت غير متاح';
    try {
      return new Intl.DateTimeFormat('ar-SA', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date);
    } catch {
      return date.toLocaleString();
    }
  }

  function renderRecentChats() {
    recentList.replaceChildren();

    if (recentChats.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state whatsapp-empty';
      const icon = document.createElement('span');
      icon.textContent = '◉';
      const title = document.createElement('b');
      title.textContent = 'لا توجد أرقام فُتحت من مسمّينك في هذه الجلسة';
      const description = document.createElement('p');
      description.textContent = 'عند طلب فتح رقم، سيظهر هنا مؤقتًا حتى تعيد تحميل الصفحة أو تغلقها.';
      empty.append(icon, title, description);
      recentList.append(empty);
      clearButton.disabled = true;
      return;
    }

    clearButton.disabled = false;
    for (const entry of recentChats) {
      const row = document.createElement('article');
      row.className = 'whatsapp-recent-row';

      const details = document.createElement('div');
      details.className = 'whatsapp-recent-details';
      const phone = document.createElement('b');
      phone.className = 'whatsapp-recent-number';
      phone.dir = 'ltr';
      phone.textContent = entry.phoneNumber;
      const openedAt = document.createElement('small');
      openedAt.textContent = `طُلب فتحه في ${formatTimestamp(entry.openedAt)}`;
      details.append(phone, openedAt);

      const actions = document.createElement('div');
      actions.className = 'whatsapp-recent-actions';

      const reopen = document.createElement('button');
      reopen.type = 'button';
      reopen.className = 'btn secondary';
      reopen.textContent = 'فتح مرة أخرى';
      reopen.addEventListener('click', () => requestOpen(entry.phoneNumber, '+966'));

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn ghost';
      remove.textContent = 'إزالة';
      remove.addEventListener('click', () => {
        recentChats = removeRecentWhatsAppChat(recentChats, entry.phoneNumber);
        renderRecentChats();
      });

      actions.append(reopen, remove);
      row.append(details, actions);
      recentList.append(row);
    }
  }

  function requestOpen(rawNumber, countryCode) {
    let normalized;
    let url;
    try {
      normalized = normalizeWhatsAppPhoneNumber(rawNumber, countryCode);
      url = buildWhatsAppClickToChatUrl(normalized);
    } catch (error) {
      const message = error instanceof RangeError
        ? 'تحقق من الرقم ومفتاح الدولة. أدخل رقمًا دوليًا صحيحًا.'
        : 'تعذر تجهيز رابط WhatsApp لهذا الإدخال.';
      showStatus(message, null, 'warning');
      return;
    }

    recentChats = addRecentWhatsAppChat(recentChats, normalized, Date.now());
    renderRecentChats();
    showStatus(
      'جهز مسمّينك رابط المحادثة. قد يطلب المتصفح فتح WhatsApp أو WhatsApp Web. لم تُرسل أي رسالة.',
      url,
    );

    // Run synchronously in the user's click/submit gesture. Wsh cannot confirm
    // whether WhatsApp opened or whether the user later sent a message.
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    requestOpen(numberInput.value, countryCodeSelect.value);
  });

  clearButton.addEventListener('click', () => {
    recentChats = [];
    renderRecentChats();
    showStatus('تم مسح سجل الأرقام المؤقت من ذاكرة الصفحة.');
  });

  renderRecentChats();

  window.WshWhatsAppDirectChat = Object.freeze({
    reset() {
      recentChats = [];
      renderRecentChats();
      showStatus('تم مسح سجل فتح WhatsApp المؤقت ضمن إعادة ضبط النموذج.');
    },
  });
}
