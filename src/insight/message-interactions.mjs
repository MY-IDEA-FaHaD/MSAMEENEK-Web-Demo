/**
 * Wsh Insight — privacy-conscious message interaction analytics.
 *
 * This module processes normalized event metadata only. It does not read messages,
 * inspect another app, access device notifications, or infer anyone's intent.
 *
 * Contract:
 * - `message` events describe a sent/received message.
 * - `delivered` / `read` events are explicit receipts for an outbound message.
 * - A response is linked only when an inbound `message` carries the source-provided
 *   `replyToMessageId` for the outbound message. No time-proximity guessing is used.
 * - Timestamps are epoch milliseconds or ISO-8601 strings.
 */

const EVENT_TYPES = new Set(["message", "delivered", "read"]);
const DIRECTIONS = new Set(["inbound", "outbound"]);
const DEFAULTS = Object.freeze({
  responseWindowMs: 24 * 60 * 60 * 1000,
  fastResponseMs: 5 * 60 * 1000,
  moderateResponseMs: 60 * 60 * 1000,
});

function parseTimestamp(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.trunc(value);
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : NaN;
  }
  return NaN;
}

function nonEmptyString(value, maxLength = 200) {
  return typeof value === "string" && value.trim().length > 0 &&
    value.trim().length <= maxLength;
}

function validateOptions(options) {
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    throw new TypeError("options must be an object");
  }
  if (options.thresholds !== undefined &&
      (!options.thresholds || typeof options.thresholds !== "object" || Array.isArray(options.thresholds))) {
    throw new TypeError("options.thresholds must be an object");
  }
  const thresholds = { ...DEFAULTS, ...(options.thresholds || {}) };
  for (const key of Object.keys(DEFAULTS)) {
    if (!Number.isSafeInteger(thresholds[key]) || thresholds[key] <= 0) {
      throw new TypeError(`thresholds.${key} must be a positive safe integer`);
    }
  }
  if (thresholds.fastResponseMs > thresholds.moderateResponseMs) {
    throw new RangeError("fastResponseMs must be <= moderateResponseMs");
  }
  if (thresholds.moderateResponseMs > thresholds.responseWindowMs) {
    throw new RangeError("moderateResponseMs must be <= responseWindowMs");
  }
  const nowMs = parseTimestamp(options.now ?? Date.now());
  if (!Number.isFinite(nowMs)) {
    throw new TypeError("options.now must be a valid epoch-millisecond or ISO-8601 timestamp");
  }
  return { thresholds, nowMs };
}

function normalizeEvent(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  if (!nonEmptyString(raw.id) || !nonEmptyString(raw.messageId) ||
      !nonEmptyString(raw.source, 100) || !EVENT_TYPES.has(raw.type)) return null;

  const occurredAt = parseTimestamp(raw.occurredAt);
  if (!Number.isFinite(occurredAt)) return null;

  if (raw.type === "message") {
    if (!DIRECTIONS.has(raw.direction)) return null;
    if (raw.replyToMessageId !== undefined &&
        (!nonEmptyString(raw.replyToMessageId) || raw.direction !== "inbound")) return null;
  } else if (raw.direction !== undefined && raw.direction !== "outbound") {
    // Delivery/read receipts in this contract refer to outbound messages only.
    return null;
  }

  if (raw.conversationId !== undefined &&
      !nonEmptyString(raw.conversationId, 200)) return null;

  return {
    id: raw.id.trim(),
    messageId: raw.messageId.trim(),
    source: raw.source.trim(),
    type: raw.type,
    direction: raw.type === "message" ? raw.direction : "outbound",
    occurredAt,
    replyToMessageId: raw.replyToMessageId?.trim(),
    conversationId: raw.conversationId?.trim(),
  };
}

function keyFor(source, messageId) {
  return `${source}\u0000${messageId}`;
}

function responseStatus(responseMs, thresholds) {
  if (responseMs <= thresholds.fastResponseMs) return "replied_fast";
  if (responseMs <= thresholds.moderateResponseMs) return "replied_moderately";
  return "replied_slowly";
}

/**
 * Analyze reply patterns for outbound messages using explicit source events.
 *
 * @param {Array<object>} rawEvents Normalized metadata events; never message bodies.
 * @param {{now?: number|string, thresholds?: object}} options
 * @returns {object} Aggregate counters and per-message evidence, without message content.
 */
export function analyzeMessageInteractions(rawEvents, options = {}) {
  if (!Array.isArray(rawEvents)) {
    throw new TypeError("events must be an array");
  }
  const { thresholds, nowMs } = validateOptions(options);

  let invalidEventCount = 0;
  let duplicateEventCount = 0;
  let futureEventCount = 0;
  let duplicateMessageCount = 0;
  let orphanReceiptCount = 0;
  let unlinkedReplyCount = 0;

  const seenEventIds = new Set();
  const events = [];

  for (const raw of rawEvents) {
    const event = normalizeEvent(raw);
    if (!event) {
      invalidEventCount += 1;
      continue;
    }
    const eventKey = keyFor(event.source, event.id);
    if (seenEventIds.has(eventKey)) {
      duplicateEventCount += 1;
      continue;
    }
    seenEventIds.add(eventKey);
    if (event.occurredAt > nowMs) {
      futureEventCount += 1;
      continue;
    }
    events.push(event);
  }

  events.sort((a, b) => a.occurredAt - b.occurredAt || a.id.localeCompare(b.id));

  const outboundByKey = new Map();
  const receiptsByKey = new Map();
  const repliesByKey = new Map();
  const inboundByConversationKey = new Map();

  for (const event of events) {
    if (event.type === "message" && event.direction === "outbound") {
      const key = keyFor(event.source, event.messageId);
      const current = outboundByKey.get(key);
      if (!current) {
        outboundByKey.set(key, event);
      } else {
        duplicateMessageCount += 1;
        // Keep the earliest original message event; do not silently overwrite it.
      }
    } else if (event.type === "delivered" || event.type === "read") {
      const key = keyFor(event.source, event.messageId);
      if (!receiptsByKey.has(key)) receiptsByKey.set(key, []);
      receiptsByKey.get(key).push(event);
    } else if (event.type === "message" && event.direction === "inbound") {
      if (event.replyToMessageId) {
        const key = keyFor(event.source, event.replyToMessageId);
        if (!repliesByKey.has(key)) repliesByKey.set(key, []);
        repliesByKey.get(key).push(event);
      }
      if (event.conversationId) {
        const conversationKey = keyFor(event.source, event.conversationId);
        if (!inboundByConversationKey.has(conversationKey)) {
          inboundByConversationKey.set(conversationKey, []);
        }
        inboundByConversationKey.get(conversationKey).push(event);
      }
    }
  }

  // Receipts/replies whose original outbound message is absent must remain visible
  // in quality counters; they must never be silently attached to another message.
  for (const [key, receipts] of receiptsByKey) {
    if (!outboundByKey.has(key)) orphanReceiptCount += receipts.length;
  }
  for (const [key, replies] of repliesByKey) {
    if (!outboundByKey.has(key)) unlinkedReplyCount += replies.length;
  }

  const items = [];
  const sourceSet = new Set();

  for (const [key, message] of outboundByKey) {
    sourceSet.add(message.source);
    const receipts = receiptsByKey.get(key) || [];
    const validReceipts = receipts.filter(event => event.occurredAt >= message.occurredAt);
    orphanReceiptCount += receipts.length - validReceipts.length;

    const deliveredAt = validReceipts
      .filter(event => event.type === "delivered")
      .map(event => event.occurredAt)
      .sort((a, b) => a - b)[0] ?? null;

    const readAt = validReceipts
      .filter(event => event.type === "read")
      .map(event => event.occurredAt)
      .sort((a, b) => a - b)[0] ?? null;

    const rawReplies = repliesByKey.get(key) || [];
    const validReplies = rawReplies.filter(event => event.occurredAt >= message.occurredAt);
    unlinkedReplyCount += rawReplies.length - validReplies.length;
    const replyAt = validReplies[0]?.occurredAt ?? null;

    // Unlinked inbound activity prevents a false "no reply" classification.
    const possibleInbound = message.conversationId && readAt !== null
      ? (inboundByConversationKey.get(keyFor(message.source, message.conversationId)) || [])
          .filter(event => event.occurredAt >= readAt &&
            event.occurredAt <= Math.min(nowMs, readAt + thresholds.responseWindowMs) &&
            event.messageId !== message.messageId &&
            event.replyToMessageId !== message.messageId)
      : [];
    const unlinkedInboundActivity = replyAt === null && possibleInbound.length > 0;

    let status;
    let responseMs = null;

    if (replyAt !== null && readAt === null) {
      status = "replied_without_read_receipt";
    } else if (replyAt !== null && readAt !== null && replyAt < readAt) {
      // A source may deliver a read receipt late. Do not create a negative response time.
      status = "reply_before_read_receipt";
    } else if (replyAt !== null && readAt !== null) {
      responseMs = replyAt - readAt;
      status = responseStatus(responseMs, thresholds);
    } else if (readAt !== null && unlinkedInboundActivity) {
      status = "unlinked_inbound_activity";
    } else if (readAt !== null) {
      status = nowMs - readAt >= thresholds.responseWindowMs
        ? "read_no_reply"
        : "awaiting_reply";
    } else if (deliveredAt !== null) {
      status = "delivered_no_read_signal";
    } else {
      status = "no_receipt";
    }

    items.push({
      source: message.source,
      messageId: message.messageId,
      conversationId: message.conversationId ?? null,
      sentAt: message.occurredAt,
      deliveredAt,
      readAt,
      replyAt,
      responseMs,
      replyCount: validReplies.length,
      unlinkedInboundActivityCount: possibleInbound.length,
      status,
    });
  }

  items.sort((a, b) => a.sentAt - b.sentAt || a.messageId.localeCompare(b.messageId));

  const counts = {
    totalOutboundMessages: items.length,
    readMessages: 0,
    repliedMessages: 0,
    repliedFast: 0,
    repliedModerately: 0,
    repliedSlowly: 0,
    repliedWithoutReadReceipt: 0,
    replyBeforeReadReceipt: 0,
    readNoReply: 0,
    awaitingReply: 0,
    unlinkedInboundActivity: 0,
    deliveredNoReadSignal: 0,
    noReceipt: 0,
  };

  for (const item of items) {
    if (item.readAt !== null) counts.readMessages += 1;
    if (item.replyAt !== null) counts.repliedMessages += 1;
    switch (item.status) {
      case "replied_fast": counts.repliedFast += 1; break;
      case "replied_moderately": counts.repliedModerately += 1; break;
      case "replied_slowly": counts.repliedSlowly += 1; break;
      case "replied_without_read_receipt": counts.repliedWithoutReadReceipt += 1; break;
      case "reply_before_read_receipt": counts.replyBeforeReadReceipt += 1; break;
      case "read_no_reply": counts.readNoReply += 1; break;
      case "awaiting_reply": counts.awaitingReply += 1; break;
      case "unlinked_inbound_activity": counts.unlinkedInboundActivity += 1; break;
      case "delivered_no_read_signal": counts.deliveredNoReadSignal += 1; break;
      case "no_receipt": counts.noReceipt += 1; break;
    }
  }

  return {
    generatedAt: nowMs,
    thresholds: { ...thresholds },
    counts,
    quality: {
      validEventCount: events.length,
      invalidEventCount,
      duplicateEventCount,
      futureEventCount,
      duplicateMessageCount,
      orphanReceiptCount,
      unlinkedReplyCount,
      sourceCount: sourceSet.size,
      sources: [...sourceSet].sort(),
    },
    items,
    disclaimer:
      "تصف هذه النتائج أحداثاً موثقة من المصدر المتصل فقط. عدم توفر إشارة قراءة لا يعني أن الرسالة لم تُقرأ، وعدم رصد رد لا يثبت التجاهل أو النية.",
  };
}
