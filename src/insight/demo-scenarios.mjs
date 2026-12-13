/**
 * Synthetic Wsh Insight message scenarios for the interactive prototype.
 * No real messages, contacts, phone numbers, accounts, or app data are used.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const SCENARIOS = new Set([
  "quick_reply",
  "moderate_reply",
  "slow_reply",
  "read_no_reply",
  "awaiting_reply",
  "unlinked_activity",
  "no_read_signal",
]);

/**
 * Build a small, deterministic event set for a prototype demonstration.
 * @param {string} scenario
 * @param {number} nowMs
 * @returns {Array<object>} Synthetic event metadata only.
 */
export function createDemoScenario(scenario, nowMs = Date.now()) {
  if (!SCENARIOS.has(scenario)) {
    throw new TypeError("Unsupported Wsh Insight demo scenario.");
  }
  if (!Number.isFinite(nowMs)) {
    throw new TypeError("nowMs must be a valid timestamp.");
  }

  const source = "wsh-synthetic-demo";
  const conversationId = "demo-conversation";
  let sentAt = nowMs - 2 * HOUR;
  const events = [{
    id: "demo-outbound-message",
    type: "message",
    messageId: "demo-message-1",
    source,
    direction: "outbound",
    occurredAt: sentAt,
    conversationId,
  }];

  const addReceipt = (type, occurredAt, id = `demo-${type}`) => {
    events.push({
      id,
      type,
      messageId: "demo-message-1",
      source,
      direction: "outbound",
      occurredAt,
      conversationId,
    });
  };

  const addReply = (occurredAt, replyToMessageId = "demo-message-1") => {
    events.push({
      id: "demo-inbound-reply",
      type: "message",
      messageId: "demo-message-2",
      source,
      direction: "inbound",
      replyToMessageId,
      occurredAt,
      conversationId,
    });
  };

  switch (scenario) {
    case "quick_reply":
      addReceipt("read", nowMs - 30 * MINUTE);
      addReply(nowMs - 28 * MINUTE);
      break;
    case "moderate_reply":
      sentAt = nowMs - 4 * HOUR;
      events[0].occurredAt = sentAt;
      addReceipt("read", nowMs - 2 * HOUR);
      addReply(nowMs - 90 * MINUTE);
      break;
    case "slow_reply":
      sentAt = nowMs - 5 * HOUR;
      events[0].occurredAt = sentAt;
      addReceipt("read", nowMs - 4 * HOUR);
      addReply(nowMs - 2 * HOUR);
      break;
    case "read_no_reply":
      sentAt = nowMs - 26 * HOUR;
      events[0].occurredAt = sentAt;
      addReceipt("read", nowMs - 25 * HOUR);
      break;
    case "awaiting_reply":
      addReceipt("read", nowMs - 20 * MINUTE);
      break;
    case "unlinked_activity":
      addReceipt("read", nowMs - HOUR);
      addReply(nowMs - 50 * MINUTE, "a-different-message-id");
      break;
    case "no_read_signal":
      addReceipt("delivered", nowMs - HOUR);
      break;
  }

  return events;
}
