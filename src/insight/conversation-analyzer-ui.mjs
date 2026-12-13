import { analyzeConversation, DEMO_CONVERSATIONS } from "./conversation-analyzer.mjs";

const byId = (id) => document.getElementById(id);
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_TEXT_LENGTH = 1_000_000;
let activeAnalysisId = 0;

function setStatus(message, kind = "info") {
  const status = byId("conversationAnalyzerStatus");
  if (!status) return;
  status.textContent = message;
  status.dataset.kind = kind;
}

function clearNode(node) {
  if (!node) return;
  while (node.firstChild) node.removeChild(node.firstChild);
}

function clearResults() {
  const results = byId("conversationAnalyzerResults");
  if (!results) return;
  clearNode(results);
  results.hidden = true;
}

function invalidateResults(statusMessage = "") {
  // Cancel any FileReader result that belongs to an older input selection.
  activeAnalysisId += 1;
  clearResults();
  if (statusMessage) setStatus(statusMessage, "info");
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = String(text);
  return node;
}

function addMetric(parent, label, value, detail = "") {
  const card = element("article", "metric-card conversation-metric");
  card.append(
    element("small", "", label),
    element("b", "", value),
    element("span", "", detail),
  );
  parent.append(card);
}

function addList(parent, title, items, renderItem) {
  const section = element("section", "conversation-result-section");
  section.append(element("h3", "", title));
  if (!items.length) {
    section.append(element("p", "muted tiny", "بيانات غير كافية لعرض هذا المؤشر."));
  } else {
    const list = element("ul", "conversation-result-list");
    for (const item of items) {
      list.append(element("li", "", renderItem(item)));
    }
    section.append(list);
  }
  parent.append(section);
}

function formatMinutes(value) {
  if (!Number.isFinite(value)) return "غير متاح";
  if (value < 60) return Math.round(value) + " دقيقة";
  const hours = Math.floor(value / 60);
  const minutes = Math.round(value % 60);
  return minutes ? hours + " ساعة و" + minutes + " دقيقة" : hours + " ساعة";
}

function formatHour(hour) {
  return String(hour).padStart(2, "0") + ":00";
}

function renderIndicator(parent, indicator) {
  const section = element("section", "conversation-indicator");
  section.append(element("h3", "", indicator.label));

  const statusText = indicator.status === "observed"
    ? "رُصدت شواهد لفظية في النص"
    : "بيانات غير كافية — لم تُرصد شواهد لغوية مباشرة من هذا النوع في النص";
  section.append(element("p", "muted tiny", statusText));

  if (indicator.evidence.length) {
    const list = element("ul", "conversation-evidence-list");
    for (const evidence of indicator.evidence) {
      const quote = element("blockquote", "", "«" + evidence.text + "»");
      const attribution = element("small", "muted", "النص كما ورد — " + evidence.speaker);
      const item = element("li", "");
      item.append(quote, attribution);
      list.append(item);
    }
    section.append(list);
  }

  section.append(element(
    "p",
    "muted tiny",
    "الثقة: " + indicator.confidence.label + ". " + indicator.confidence.explanation,
  ));
  parent.append(section);
}

function renderResults(result) {
  const output = byId("conversationAnalyzerResults");
  if (!output) return;
  clearNode(output);
  output.hidden = false;

  output.append(element("h3", "conversation-results-title", result.statusLabel));
  output.append(element(
    "p",
    "muted tiny",
    "نوع النص: " + result.format + ". عدد الرسائل: " + result.messageCount + ". الأطراف: " + result.participantCount + ".",
  ));

  const summary = element("div", "metric-grid conversation-summary");
  addMetric(summary, "عدد الرسائل", result.messageCount, "الرسائل التي أمكن فصلها");
  addMetric(summary, "عدد الأطراف", result.participantCount, "بحسب أسماء المرسلين في النص");
  addMetric(summary, "متوسط طول الرسالة", result.averageMessageLength ?? "غير متاح", "حرفًا تقريبًا");
  addMetric(summary, "الأسطر التالفة", result.diagnostics.malformedLines ?? 0, "لم تُستخدم كرسائل مستقلة");
  output.append(summary);

  addList(
    output,
    "نسبة المشاركة لكل طرف",
    result.speakerShares,
    (item) => item.speaker + ": " + item.messageCount + " رسالة (" + item.sharePercent + "%) — متوسط طول الرسالة " + (item.averageMessageLength ?? "غير متاح") + " حرفًا",
  );

  const timing = result.timing;
  const timingSection = element("section", "conversation-result-section");
  timingSection.append(element("h3", "", "المؤشرات الزمنية"));
  if (timing.status !== "available") {
    timingSection.append(element(
      "p",
      "muted tiny",
      "بيانات غير كافية: الصيغة العامة أو النص الحالي لا يحتوي على توقيتات صالحة لقياس الردود وفترات الصمت.",
    ));
  } else {
    timingSection.append(element(
      "p",
      "muted tiny",
      "تم تحليل توقيت " + timing.timestampedMessageCount + " رسالة (" + timing.timestampCoveragePercent + "% من الرسائل). تُعرّف فترة الصمت هنا بأنها أكثر من " + timing.silenceThresholdHours + " ساعة، ونافذة الرد حتى " + timing.replyWindowHours + " ساعة.",
    ));
    addList(
      timingSection,
      "من يبدأ بعد فترة صمت؟",
      timing.initiatorsAfterSilence,
      (item) => item.speaker + ": " + item.count + " مرة بعد فترة صمت",
    );
    addList(
      timingSection,
      "سرعة الرد المرصودة بين الأطراف",
      timing.responseTimes,
      (item) => "من " + item.from + " إلى " + item.to + ": " + item.responseCount + " رد — المتوسط " + formatMinutes(item.averageMinutes) + "، والوسيط " + formatMinutes(item.medianMinutes),
    );
    addList(
      timingSection,
      "أوقات الذروة (حسب ساعة الرسالة)",
      timing.peakHours,
      (item) => formatHour(item.hour) + " — " + item.count + " رسالة",
    );
    timingSection.append(element(
      "p",
      "muted tiny",
      "أطول فجوة بين رسالتين متتاليتين: " + formatMinutes(timing.longestGapMinutes) + ".",
    ));
  }
  output.append(timingSection);

  const language = element("section", "conversation-result-section");
  language.append(element("h3", "", "مؤشرات لغوية قابلة للملاحظة"));
  for (const indicator of Object.values(result.linguisticIndicators)) {
    renderIndicator(language, indicator);
  }
  output.append(language);

  const limitations = element("section", "conversation-result-section");
  limitations.append(element("h3", "", "حدود التحليل"));
  const limitationList = element("ul", "conversation-result-list");
  for (const text of result.limitations) limitationList.append(element("li", "", text));
  limitations.append(limitationList);
  output.append(limitations);

  if (
    result.diagnostics.continuationLines ||
    result.diagnostics.systemLines ||
    result.diagnostics.malformedLines
  ) {
    output.append(element(
      "p",
      "muted tiny",
      "تنظيف النص: " + result.diagnostics.continuationLines + " سطر متابعة، " + result.diagnostics.systemLines + " سطر نظام مستبعد، " + result.diagnostics.malformedLines + " سطر غير مفهوم.",
    ));
  }
}

function readFileLocally(file) {
  return new Promise((resolve, reject) => {
    if (typeof FileReader === "undefined") {
      reject(new Error("ميزة قراءة الملفات غير متاحة في هذا المتصفح."));
      return;
    }
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(String(reader.result || "")), { once: true });
    reader.addEventListener("error", () => reject(new Error("تعذرت قراءة الملف محليًا.")), { once: true });
    reader.readAsText(file);
  });
}

async function analyzeCurrentInput(event) {
  event.preventDefault();
  const analysisId = ++activeAnalysisId;
  clearResults();
  const textInput = byId("conversationText");
  const fileInput = byId("conversationFile");
  const file = fileInput?.files?.[0] || null;
  let sourceText = textInput?.value || "";

  try {
    if (file) {
      if (!/\.txt$/iu.test(file.name || "")) {
        setStatus("صيغة الملف غير مدعومة. اختر ملف تصدير دردشة بامتداد .txt.", "warning");
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        setStatus("حجم الملف أكبر من الحد المحلي المسموح (2 ميغابايت).", "warning");
        return;
      }
      setStatus("تتم قراءة الملف داخل ذاكرة المتصفح فقط…", "info");
      sourceText = await readFileLocally(file);
      // A newer file selection or text edit makes this read obsolete.
      if (analysisId !== activeAnalysisId) return;
      if (textInput) textInput.value = sourceText;
    }

    if (!sourceText.trim()) {
      setStatus("الصق نص المحادثة أو اختر ملف .txt أو حمّل عينة تجريبية.", "warning");
      return;
    }
    if (sourceText.length > MAX_TEXT_LENGTH) {
      setStatus("النص أطول من الحد المسموح لهذه الجلسة.", "warning");
      return;
    }

    const result = analyzeConversation(sourceText);
    renderResults(result);
    setStatus(
      result.status === "sufficient"
        ? "اكتمل التحليل الوصفي محليًا. راجع الأدلة والحدود قبل تفسير النتائج."
        : "تم تحليل النص، لكن البيانات غير كافية لإصدار مؤشرات لغوية أو إحصائية موثوقة.",
      result.status === "sufficient" ? "success" : "warning",
    );
  } catch (error) {
    if (analysisId !== activeAnalysisId) return;
    setStatus(error instanceof Error ? error.message : "تعذر تحليل النص الممرّر.", "error");
  }
}

function loadSelectedDemo() {
  const selected = byId("conversationDemo")?.value;
  const sample = DEMO_CONVERSATIONS.find((item) => item.id === selected);
  if (!sample) {
    setStatus("اختر إحدى المحادثات الاصطناعية أولًا.", "warning");
    return;
  }
  invalidateResults();
  const textInput = byId("conversationText");
  const fileInput = byId("conversationFile");
  if (textInput) textInput.value = sample.text;
  if (fileInput) fileInput.value = "";
  setStatus("تم تحميل عينة اصطناعية: " + sample.label + ". لم يتم استخدام أي محادثة حقيقية.", "success");
}

function reset() {
  const textInput = byId("conversationText");
  const fileInput = byId("conversationFile");
  const demoInput = byId("conversationDemo");
  const form = byId("conversationAnalyzerForm");
  invalidateResults();
  if (form) form.reset();
  if (textInput) textInput.value = "";
  if (fileInput) fileInput.value = "";
  if (demoInput) demoInput.value = "";
  setStatus("تم مسح نص المحادثة والملف والنتائج من الواجهة.", "info");
}

function initialize() {
  const form = byId("conversationAnalyzerForm");
  if (!form) return;

  form.addEventListener("submit", analyzeCurrentInput);
  byId("loadConversationDemo")?.addEventListener("click", loadSelectedDemo);
  byId("clearConversationAnalysis")?.addEventListener("click", reset);
  byId("conversationText")?.addEventListener("input", () => {
    const fileInput = byId("conversationFile");
    if (fileInput) fileInput.value = "";
    invalidateResults("تغيّر النص؛ أعد التحليل لتحديث النتائج.");
  });
  byId("conversationFile")?.addEventListener("change", () => {
    const file = byId("conversationFile")?.files?.[0];
    invalidateResults();
    if (file) {
      setStatus("تم اختيار " + file.name + ". سيُقرأ محليًا عند الضغط على «حلّل المحادثة».", "info");
    } else {
      setStatus("لم يتم اختيار ملف. يمكنك لصق النص أو اختيار ملف آخر.", "info");
    }
  });
}

if (typeof window !== "undefined") {
  window.WshConversationAnalyzerDemo = Object.freeze({ reset });
}
if (typeof document !== "undefined") initialize();
