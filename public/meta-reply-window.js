const HOUR = 60 * 60 * 1000;

export function metaReplyWindow(lastInboundAt, now = Date.now()) {
 const inboundAt = Date.parse(lastInboundAt);
 if (!Number.isFinite(inboundAt)) return { kind: 'closed', inboundAt: null };
 const age = now - inboundAt;
 if (age <= 24 * HOUR) return { kind: 'standard', minutesLeft: Math.min(1440, Math.ceil((24 * HOUR - age) / 60000)) };
 return { kind: age <= 7 * 24 * HOUR ? 'extended' : 'closed', inboundAt };
}
