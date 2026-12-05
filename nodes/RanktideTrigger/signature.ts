import { createHmac, timingSafeEqual } from 'crypto';
import type { IDataObject } from 'n8n-workflow';
import { isRecord } from '../shared/transport';

export interface RanktideEvent extends IDataObject {
	id: string;
	event: string;
	data: IDataObject;
}

/** How far a signature's timestamp may be from now before it is refused. */
const TOLERANCE_MS = 5 * 60_000;

function parseEvent(body: Buffer): RanktideEvent | null {
	let event: unknown;
	try {
		event = JSON.parse(body.toString());
	} catch {
		return null;
	}
	return isRecord(event) &&
		typeof event.id === 'string' &&
		typeof event.event === 'string' &&
		isRecord(event.data)
		? { ...event, id: event.id, event: event.event, data: event.data }
		: null;
}

/**
 * Checks `t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>." and the raw body>`
 * against the original bytes, and refuses a stale timestamp.
 */
export function verifyEvent(
	body: Buffer,
	header: unknown,
	secret: string,
	now = Date.now(),
): RanktideEvent | null {
	if (typeof header !== 'string' || !secret) return null;
	const match = /^t=(\d{10}),v1=([a-f0-9]{64})$/u.exec(header);
	if (!match || Math.abs(now - Number(match[1]) * 1_000) > TOLERANCE_MS) return null;
	const expected = createHmac('sha256', secret).update(`${match[1]}.`).update(body).digest();
	if (!timingSafeEqual(expected, Buffer.from(match[2], 'hex'))) return null;
	return parseEvent(body);
}
