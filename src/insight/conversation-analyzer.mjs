/**
 * Pure, local-only conversation parsing and analysis.
 * No browser, network, storage, or service dependencies.
 */

const MIN_MESSAGES = 6;
const BIDI_MARKS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu;
const DATE_LIKE = /^\s*\[?\s*\d{1,4}\s*[./-]\s*\d{1,2}\s*[./-]\s*\d{1,4}/u;

const ARABIC_DIGITS = Object.freeze({
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
  "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4",
  "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
});

function normalizeDigits(value) {
  return String(value).replace(/[٠-٩۰-۹]/gu, (digit) => ARABIC_DIGITS[digit] || digit);
}

function cleanHeader(value) {
  return normalizeDigits(value)
    .replace(BIDI_MARKS, "")
    .replace(/[،]/gu, ",")
    .replace(/\s*,\s*/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

function twoDigitYear(value) {
  const year = Number(value);
  if (String(value).length >= 4) return year;
  return year <= 69 ? 2000 + year : 1900 + year;
}

/** Numeric date/time parser; ambiguous dates default to DMY unless MDY is requested. */
export function parseConversationTimestamp(raw, { dateOrder = "DMY" } = {}) {
  const normalized = cleanHeader(raw);
  const match = normalized.match(
    /^(\d{1,4})[./-](\d{1,2})[./-](\d{2,4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM|ص|م)?$/iu,
  );
  if (!match) return null;

  const [, first, secondDatePart, third, rawHour, rawMinute, rawSecond = "0", rawMeridiem = ""] = match;
  let year;
  let month;
  let day;

  if (first.length === 4) {
    year = Number(first);
    month = Number(secondDatePart);
    day = Number(third);
  } else {
    year = twoDigitYear(third);
    const left = Number(first);
    const right = Number(secondDatePart);
    if (left > 12) {
      day = left;
      month = right;
    } else if (right > 12) {
      month = left;
      day = right;
    } else if (String(dateOrder).toUpperCase() === "MDY") {
      month = left;
      day = right;
    } else {
      day = left;
      month = right;
    }
  }

  let hour = Number(rawHour);
  const minute = Number(rawMinute);
  const secondValue = Number(rawSecond);
  const meridiem = rawMeridiem.toUpperCase();
  if (meridiem === "AM" || meridiem === "ص") {
    if (hour < 1 || hour > 12) return null;
    hour %= 12;
  } else if (meridiem === "PM" || meridiem === "م") {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + 12;
  }

  if (
    year < 1970 || year > 2200 ||
    month < 1 || month > 12 ||
    day < 1 || day > 31 ||
    hour < 0 || hour > 23 ||
    minute < 0 || minute > 59 ||
    secondValue < 0 || secondValue > 59
  ) return null;

  const date = new Date(year, month - 1, day, hour, minute, secondValue, 0);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) return null;

  return date.getTime();
}

function parseWhatsAppHeader(line, options) {
  const ios = line.match(/^\s*\[([^\]]+)\]\s*(.{1,100}?)\s*:\s?(.*)$/u);
  if (ios) {
    const timestamp = parseConversationTimestamp(ios[1], options);
    if (timestamp !== null) {
      return { format: "whatsapp-ios", timestamp, speaker: ios[2].trim(), text: ios[3] };
    }
  }

  const android = line.match(/^\s*(.+?)\s+[–—-]\s+(.{1,100}?)\s*:\s?(.*)$/u);
  if (android) {
    const timestamp = parseConversationTimestamp(android[1], options);
    if (timestamp !== null) {
      return { format: "whatsapp-android", timestamp, speaker: android[2].trim(), text: android[3] };
    }
  }

  return null;
}

function parseTimestampedGenericHeader(line, options) {
  const match = line.match(/^\s*(\d{4}-\d{2}-\d{2}\s+\d{1,2}:\d{2}(?::\d{2})?)\s+(.{1,100}?)\s*:\s?(.*)$/u);
  if (!match) return null;
  const timestamp = parseConversationTimestamp(match[1], options);
  if (timestamp === null) return null;
  return { format: "generic-timestamped", timestamp, speaker: match[2].trim(), text: match[3] };
}

function isSystemNotice(line) {
  return /end-to-end encrypted|مشفّرة تمامًا بين الطرفين|مشفرة تماما بين الطرفين|تم تغيير رمز الأمان|security code changed/iu.test(line);
}

/**
 * Parses iOS/Android WhatsApp exports and generic "Name: message" transcripts.
 * Unrecognized continuation lines are joined to the previous message.
 */
export function parseConversationText(input, options = {}) {
  if (typeof input !== "string") {
    throw new TypeError("Conversation input must be a string.");
  }

  const dateOrder = options.dateOrder === "MDY" ? "MDY" : "DMY";
  const lines = input.replace(/^\uFEFF/u, "").split(/\r\n?|\n/u);
  const messages = [];
  const formats = new Set();
  const diagnostics = {
    totalLines: lines.length,
    blankLines: 0,
    malformedLines: 0,
    continuationLines: 0,
    systemLines: 0,
    timestampedMessageCount: 0,
  };
  let current = null;

  for (const rawLine of lines) {
    const line = rawLine.replace(BIDI_MARKS, "").trimEnd();
    if (!line.trim()) {
      diagnostics.blankLines += 1;
      continue;
    }

    const whatsappHeader = parseWhatsAppHeader(line, { dateOrder });
    const genericTimestampHeader = whatsappHeader ? null : parseTimestampedGenericHeader(line, { dateOrder });
    const header = whatsappHeader || genericTimestampHeader;

    if (header) {
      const speaker = header.speaker.trim();
      if (!speaker) {
        diagnostics.malformedLines += 1;
        current = null;
        continue;
      }
      const message = {
        index: messages.length,
        speaker,
        text: header.text,
        timestamp: header.timestamp,
        format: header.format,
      };
      messages.push(message);
      formats.add(header.format);
      diagnostics.timestampedMessageCount += 1;
      current = message;
      continue;
    }

    if (DATE_LIKE.test(line)) {
      if (isSystemNotice(line)) {
        diagnostics.systemLines += 1;
      } else {
        diagnostics.malformedLines += 1;
      }
      current = null;
      continue;
    }

    if (isSystemNotice(line)) {
      diagnostics.systemLines += 1;
      current = null;
      continue;
    }

    if (/^\s*\[[^\]]+\]/u.test(line)) {
      diagnostics.malformedLines += 1;
      current = null;
      continue;
    }

    const generic = line.match(/^\s*([^:\n]{1,100}):\s?(.*)$/u);
    if (generic && !/^\d{1,4}[./-]\d{1,2}[./-]\d{1,4}\b/u.test(generic[1].trim())) {
      const speaker = generic[1].trim();
      if (!speaker) {
        diagnostics.malformedLines += 1;
        current = null;
        continue;
      }
      current = {
        index: messages.length,
        speaker,
        text: generic[2],
        timestamp: null,
        format: "generic",
      };
      messages.push(current);
      formats.add("generic");
      continue;
    }

    if (current) {
      current.text += (current.text ? "\n" : "") + line.trim();
      diagnostics.continuationLines += 1;
    } else if (isSystemNotice(line)) {
      diagnostics.systemLines += 1;
    } else {
      diagnostics.malformedLines += 1;
    }
  }

  const participants = [...new Set(messages.map((message) => message.speaker))];
  const format = formats.size === 0
    ? "unknown"
    : formats.size > 1
      ? "mixed"
      : [...formats][0];

  return { messages, participants, format, diagnostics };
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

function round(value, digits = 1) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

const INDICATORS = Object.freeze([
  {
    id: "followUpQuestions",
    label: "أسئلة متابعة واستيضاح",
    patterns: [
      /[؟?]/u,
      /\b(what|when|where|who|why|how|did|do|does|are|is|have|any update|let me know)\b/iu,
      /(كيف|متى|وين|أين|من متى|هل|وش صار|ماذا حدث|طمني|طمّني|كيف كان|صار شيء)/iu,
    ],
  },
  {
    id: "appreciationAndRespect",
    label: "عبارات تقدير واحترام",
    patterns: [
      /(شكرا|شكرًا|يعطيك العافية|ممتن|ممتنة|أقدر لك|أقدّر|من فضلك|لو سمحت|احترم وقتك|مع كامل الاحترام|أتفهم|تسلم|الله يعافيك)/u,
      /\b(thank you|thanks|please|i appreciate|much appreciated|respect|respectfully|i understand|you're welcome)\b/iu,
    ],
  },
  {
    id: "hesitation",
    label: "عبارات تردد أو عدم يقين",
    patterns: [
      /(يمكن|ربما|لست متأكد|مو متأكد|ماني متأكد|ما أدري|لا أعلم|خلني أفكر|أحتاج وقت|لاحقا|لاحقًا|بعدين|إذا أمكن|مو واضح)/u,
      /\b(maybe|perhaps|not sure|i am unsure|i'm unsure|let me think|i need time|possibly|i think|later)\b/iu,
    ],
  },
  {
    id: "tension",
    label: "مؤشرات انزعاج أو توتر في الصياغة",
    patterns: [
      /(منزعج|منزعجة|ضايقني|أزعجني|متوتر|متوترة|غاضب|غاضبة|زعلان|زعلانة|ما يعجبني|توقف عن|كفى|خلنا نهدأ|خلّنا نهدأ|هذا غير مقبول)/u,
      /\b(upset|annoyed|frustrated|angry|stop doing that|this is not okay|not acceptable|calm down)\b/iu,
    ],
  },
]);

function analyzeLanguage(messages, enoughData) {
  return Object.fromEntries(INDICATORS.map((indicator) => {
    const evidence = [];
    if (enoughData) {
      for (const message of messages) {
        if (indicator.patterns.some((pattern) => pattern.test(message.text))) {
          evidence.push({
            speaker: message.speaker,
            text: message.text.trim().slice(0, 260),
            timestamp: message.timestamp,
          });
          if (evidence.length >= 4) break;
        }
      }
    }

    const status = enoughData && evidence.length
      ? "observed"
      : "insufficient_data";

    return [indicator.id, {
      label: indicator.label,
      status,
      evidence,
      confidence: {
        label: "غير مُعايرة",
        explanation: "لا يستخدم هذا النموذج درجة ثقة احتمالية؛ المعروض هو وجود اقتباس نصي مباشر فقط، وليس تقديرًا علميًا أو حكمًا على المتحدث.",
      },
    }];
  }));
}

/**
 * Calculates descriptive counts and timing patterns from a parsed transcript.
 * No psychological, emotional, intent, or personality inference is performed.
 */
export function analyzeConversation(input, options = {}) {
  const parsed = typeof input === "string"
    ? parseConversationText(input, options)
    : input;

  if (!parsed || !Array.isArray(parsed.messages)) {
    throw new TypeError("Expected conversation text or a parsed conversation.");
  }

  const messages = parsed.messages;
  const participants = parsed.participants || [...new Set(messages.map((message) => message.speaker))];
  const messageCount = messages.length;
  const enoughData = messageCount >= MIN_MESSAGES && participants.length >= 2;

  const speakerShares = participants.map((speaker) => {
    const ownMessages = messages.filter((message) => message.speaker === speaker);
    const lengths = ownMessages.map((message) => Array.from(message.text.trim()).length);
    const averageLength = lengths.length
      ? round(lengths.reduce((sum, value) => sum + value, 0) / lengths.length)
      : null;
    return {
      speaker,
      messageCount: ownMessages.length,
      sharePercent: messageCount ? round((ownMessages.length / messageCount) * 100, 1) : 0,
      averageMessageLength: averageLength,
    };
  });

  const totalCharacters = messages.reduce(
    (sum, message) => sum + Array.from(message.text.trim()).length,
    0,
  );

  const timedMessages = messages
    .filter((message) => Number.isFinite(message.timestamp))
    .sort((a, b) => a.timestamp - b.timestamp || a.index - b.index);

  const timingAvailable = timedMessages.length >= 2;
  const silenceThresholdHours = Number.isFinite(options.silenceThresholdHours)
    ? Math.max(0, options.silenceThresholdHours)
    : 24;
  const replyWindowHours = Number.isFinite(options.replyWindowHours)
    ? Math.max(0, options.replyWindowHours)
    : 24;

  const initiatorCounts = new Map();
  const responseSamples = new Map();
  const hourCounts = new Map();
  let longestGapMinutes = null;

  for (const message of timedMessages) {
    const hour = new Date(message.timestamp).getHours();
    hourCounts.set(hour, (hourCounts.get(hour) || 0) + 1);
  }

  for (let index = 1; index < timedMessages.length; index += 1) {
    const previous = timedMessages[index - 1];
    const current = timedMessages[index];
    const gapMinutes = Math.max(0, (current.timestamp - previous.timestamp) / 60_000);
    longestGapMinutes = longestGapMinutes === null
      ? gapMinutes
      : Math.max(longestGapMinutes, gapMinutes);

    if (gapMinutes > silenceThresholdHours * 60) {
      initiatorCounts.set(current.speaker, (initiatorCounts.get(current.speaker) || 0) + 1);
    } else if (
      gapMinutes > 0 &&
      gapMinutes <= replyWindowHours * 60 &&
      current.speaker !== previous.speaker
    ) {
      const key = previous.speaker + "\u0000" + current.speaker;
      const samples = responseSamples.get(key) || {
        from: previous.speaker,
        to: current.speaker,
        minutes: [],
      };
      samples.minutes.push(gapMinutes);
      responseSamples.set(key, samples);
    }
  }

  const responseTimes = [...responseSamples.values()].map((sample) => ({
    from: sample.from,
    to: sample.to,
    responseCount: sample.minutes.length,
    averageMinutes: round(sample.minutes.reduce((sum, value) => sum + value, 0) / sample.minutes.length),
    medianMinutes: round(median(sample.minutes)),
  }));

  const initiatorsAfterSilence = [...initiatorCounts.entries()]
    .map(([speaker, count]) => ({ speaker, count }))
    .sort((a, b) => b.count - a.count || a.speaker.localeCompare(b.speaker));

  const peakHours = [...hourCounts.entries()]
    .map(([hour, count]) => ({ hour, count }))
    .sort((a, b) => b.count - a.count || a.hour - b.hour)
    .slice(0, 3);

  const averageMessageLength = messageCount
    ? round(totalCharacters / messageCount)
    : null;

  return {
    status: enoughData ? "sufficient" : "insufficient_data",
    statusLabel: enoughData ? "بيانات كافية للوصف الإحصائي" : "بيانات غير كافية",
    messageCount,
    participantCount: participants.length,
    speakerShares,
    averageMessageLength,
    timing: {
      status: timingAvailable ? "available" : "insufficient_data",
      timestampedMessageCount: timedMessages.length,
      timestampCoveragePercent: messageCount
        ? round((timedMessages.length / messageCount) * 100, 1)
        : 0,
      silenceThresholdHours,
      replyWindowHours,
      initiatorsAfterSilence: timingAvailable ? initiatorsAfterSilence : [],
      responseTimes: timingAvailable ? responseTimes : [],
      peakHours: timingAvailable ? peakHours : [],
      longestGapMinutes: timingAvailable ? round(longestGapMinutes) : null,
    },
    linguisticIndicators: analyzeLanguage(messages, enoughData),
    diagnostics: parsed.diagnostics || {
      totalLines: 0,
      blankLines: 0,
      malformedLines: 0,
      continuationLines: 0,
      systemLines: 0,
      timestampedMessageCount: timedMessages.length,
    },
    format: parsed.format || "unknown",
    limitations: [
      "النتيجة تصف عدد الرسائل وتوقيتها وصياغتها في النص الممرّر فقط.",
      "لا تثبت مشاعر أي طرف أو نواياه أو شخصيته، ولا تقدم تشخيصًا نفسيًا.",
      "غياب عبارة من النص لا يثبت غياب الشعور أو الموقف خارج المحادثة.",
      "توقيتات التصدير لا تكشف ما حدث في تطبيق آخر أو خارج النص المستورد.",
      "مستوى الثقة الاحتمالي غير مُعاير؛ تُعرض الشواهد اللفظية المباشرة فقط.",
    ],
  };
}

/** Three fully synthetic transcripts for an immediate, privacy-safe preview. */
export const DEMO_CONVERSATIONS = Object.freeze([
  Object.freeze({
    id: "arabic-respect",
    label: "حوار عربي — متابعة وتقدير",
    text: [
      "[31/12/2025, 09:00 ص] ليان: صباح الخير، كيف كان اجتماعك أمس؟",
      "[31/12/2025, 09:08 ص] سامر: صباح النور، كان جيدًا والحمد لله.",
      "[31/12/2025, 09:12 ص] ليان: الحمد لله، وهل وصلت للملاحظات التي أرسلتها؟",
      "[31/12/2025, 09:20 ص] سامر: نعم، شكرًا لك، أقدر ترتيبك لها.",
      "[31/12/2025, 09:25 ص] ليان: يسعدني أنها أفادتك.",
      "[31/12/2025, 09:31 ص] سامر: يعطيك العافية، سأراجعها بعد الظهر.",
      "[31/12/2025, 09:40 ص] ليان: تمام، هل يناسبك أن نراجعها غدًا؟",
      "[31/12/2025, 09:47 ص] سامر: نعم، شكرًا لتنسيقك.",
    ].join("\n"),
  }),
  Object.freeze({
    id: "arabic-hesitation",
    label: "حوار عربي — تردد في الصياغة",
    text: [
      "[31/12/2025, 10:00 ص] نورة: هل حسمت موعد الرحلة؟",
      "[31/12/2025, 10:12 ص] مازن: لست متأكدًا حتى الآن.",
      "[31/12/2025, 10:18 ص] نورة: هل تحتاج وقتًا إضافيًا؟",
      "[31/12/2025, 10:26 ص] مازن: ربما، خلني أفكر وأرد عليك.",
      "[31/12/2025, 10:30 ص] نورة: لا بأس، متى تتوقع أن تعرف؟",
      "[31/12/2025, 10:42 ص] مازن: يمكن مساء اليوم إذا اتضحت الأمور.",
      "[31/12/2025, 10:48 ص] نورة: حسنًا، أرسل لي تحديثًا عندما تستطيع.",
      "[31/12/2025, 11:00 ص] مازن: شكرًا لتفهمك.",
    ].join("\n"),
  }),
  Object.freeze({
    id: "english-planning",
    label: "English chat — planning",
    text: [
      "[12/31/2025, 2:00 PM] Alex: Are we still meeting tomorrow?",
      "[12/31/2025, 2:07 PM] Jordan: Yes, I think so. I will confirm later.",
      "[12/31/2025, 2:14 PM] Alex: What time works best for you?",
      "[12/31/2025, 2:21 PM] Jordan: Maybe around noon.",
      "[12/31/2025, 2:29 PM] Alex: Thank you. Please send me an update.",
      "[12/31/2025, 2:35 PM] Jordan: Thanks, I appreciate the reminder.",
      "[12/31/2025, 2:41 PM] Alex: Great, speak soon.",
      "[12/31/2025, 2:49 PM] Jordan: Sounds good.",
    ].join("\n"),
  }),
]);
