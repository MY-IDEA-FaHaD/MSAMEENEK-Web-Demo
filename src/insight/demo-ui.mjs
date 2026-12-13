import { analyzeMessageInteractions } from "./message-interactions.mjs";
import { createDemoScenario } from "./demo-scenarios.mjs";

const $ = (id) => document.getElementById(id);

const STATUS_LABELS = Object.freeze({
  replied_fast: "رُصد رد سريع بعد إشارة القراءة.",
  replied_moderately: "رُصد رد بعد مدة متوسطة من إشارة القراءة.",
  replied_slowly: "رُصد رد بعد مدة أطول من إشارة القراءة.",
  replied_without_read_receipt: "رُصد رد مرتبط، لكن لا تتوفر إشارة قراءة.",
  reply_before_read_receipt: "توقيت الرد أسبق من إشارة القراءة الواردة من المصدر.",
  read_no_reply: "لم يُرصد رد مرتبط خلال نافذة الـ24 ساعة في بيانات هذا المثال.",
  awaiting_reply: "إشارة القراءة موجودة، ولم تنتهِ نافذة انتظار الرد.",
  unlinked_inbound_activity: "يوجد نشاط وارد في المحادثة، لكن لا يمكن ربطه بهذه الرسالة تحديداً.",
  delivered_no_read_signal: "رُصد التسليم، ولا تتوفر إشارة قراءة.",
  no_receipt: "لا تتوفر إشارة تسليم أو قراءة في هذا المثال.",
});

function renderMessageInsightDemo() {
  const select = $("messageInsightScenario");
  const form = $("messageInsightDemoForm");
  if (!select || !form) return;

  const now = Date.now();
  try {
    const events = createDemoScenario(select.value, now);
    const result = analyzeMessageInteractions(events, { now });
    const counts = result.counts;

    const values = {
      messageInsightFast: counts.repliedFast,
      messageInsightModerate: counts.repliedModerately,
      messageInsightSlow: counts.repliedSlowly,
      messageInsightNoReply: counts.readNoReply,
      messageInsightAwaiting: counts.awaitingReply,
      messageInsightUnlinked: counts.unlinkedInboundActivity,
      messageInsightNoRead: counts.deliveredNoReadSignal,
    };

    for (const [id, value] of Object.entries(values)) {
      const node = $(id);
      if (node) node.textContent = new Intl.NumberFormat("ar-SA").format(value);
    }

    const item = result.items[0];
    const status = $("messageInsightDemoStatus");
    if (status) {
      status.textContent = item
        ? STATUS_LABELS[item.status] || "تعذر تحديد حالة هذا المثال."
        : "لا توجد أحداث كافية للتحليل.";
    }

    const detail = $("messageInsightDemoDetail");
    if (detail) {
      detail.textContent =
        `مصدر البيانات: محاكاة داخل مسمّينك. عدد الأحداث: ${result.quality.validEventCount}. لا يوجد اتصال بواتساب أو iMessage أو سجل الهاتف.`;
    }
  } catch {
    const status = $("messageInsightDemoStatus");
    if (status) status.textContent = "تعذر تحليل المثال. اختر سيناريو آخر ثم أعد المحاولة.";
  }
}

const form = $("messageInsightDemoForm");
if (form) {
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    renderMessageInsightDemo();
  });
  renderMessageInsightDemo();
}

window.WshMessageInsightDemo = Object.freeze({
  reset() {
    const select = $("messageInsightScenario");
    if (select) select.selectedIndex = 0;
    renderMessageInsightDemo();
  },
});
