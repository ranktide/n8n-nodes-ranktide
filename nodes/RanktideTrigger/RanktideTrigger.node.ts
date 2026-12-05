import { randomBytes } from 'crypto';
import {
	NodeApiError,
	NodeConnectionTypes,
	type IDataObject,
	type IHookFunctions,
	type INodeType,
	type INodeTypeDescription,
	type IWebhookFunctions,
	type IWebhookResponseData,
} from 'n8n-workflow';
import { isRecord, isSuccess, ranktideRequest, type RanktideResponse } from '../shared/transport';
import { RANKTIDE_EVENTS } from './events';
import { verifyEvent } from './signature';

const SUBSCRIPTIONS = '/webhook-subscriptions/n8n';

/** What n8n gives a webhook: the original bytes are needed for the signature. */
interface RawRequest {
	rawBody?: Buffer;
	readRawBody(): Promise<void>;
}

/** The subscription this trigger made, kept in the workflow's static data. */
interface Subscription extends IDataObject {
	subscriptionId: string;
	signingSecret: string;
	webhookUrl: string;
	events: string;
}

function selectedEvents(context: IHookFunctions | IWebhookFunctions): string[] {
	const events = context.getNodeParameter('events', []);
	return Array.isArray(events) ? events.filter((event) => typeof event === 'string') : [];
}

function savedSubscription(data: IDataObject): Subscription | null {
	const { subscriptionId, signingSecret, webhookUrl, events } = data;
	return typeof subscriptionId === 'string' &&
		typeof signingSecret === 'string' &&
		typeof webhookUrl === 'string' &&
		typeof events === 'string'
		? { subscriptionId, signingSecret, webhookUrl, events }
		: null;
}

function refused(
	context: IHookFunctions,
	{ status, error }: RanktideResponse,
	action: string,
): NodeApiError {
	return new NodeApiError(
		context.getNode(),
		{},
		{
			httpCode: String(status),
			message: `Ranktide could not ${action} the subscription (HTTP ${status}).`,
			description:
				status === 403 || status === 404
					? 'Use an owner or admin API key with Allow webhook subscriptions turned on.'
					: error,
		},
	);
}

export class RanktideTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Ranktide Trigger',
		name: 'ranktideTrigger',
		icon: { light: 'file:../../icons/ranktide.svg', dark: 'file:../../icons/ranktide.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].join(", ")}}',
		description: 'Starts the workflow when selected events happen in your Ranktide workspace',
		defaults: { name: 'Ranktide Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'ranktideApi', required: true }],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				required: true,
				default: [],
				options: RANKTIDE_EVENTS,
				description: 'The workspace events that start this workflow',
			},
		],
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const saved = savedSubscription(this.getWorkflowStaticData('node'));
				if (
					!saved ||
					saved.webhookUrl !== this.getNodeWebhookUrl('default') ||
					saved.events !== selectedEvents(this).join(',')
				)
					return false;
				const response = await ranktideRequest.call(
					this,
					'GET',
					`${SUBSCRIPTIONS}/${saved.subscriptionId}`,
				);
				if (response.status === 404) return false;
				if (!isSuccess(response.status)) throw refused(this, response, 'check');
				return true;
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const webhookUrl = this.getNodeWebhookUrl('default') ?? '';
				const events = selectedEvents(this);
				const signingSecret = randomBytes(32).toString('hex');
				const response = await ranktideRequest.call(this, 'POST', SUBSCRIPTIONS, {
					body: { url: webhookUrl, events, signingSecret },
				});
				const subscriptionId = isRecord(response.data) ? response.data.id : undefined;
				if (!isSuccess(response.status) || typeof subscriptionId !== 'string')
					throw refused(this, response, 'create');
				const subscription: Subscription = {
					subscriptionId,
					signingSecret,
					webhookUrl,
					events: events.join(','),
				};
				Object.assign(this.getWorkflowStaticData('node'), subscription);
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const data = this.getWorkflowStaticData('node');
				if (typeof data.subscriptionId === 'string') {
					const { status } = await ranktideRequest.call(
						this,
						'POST',
						`${SUBSCRIPTIONS}/${data.subscriptionId}/unsubscribe`,
						{ body: {} },
					);
					// A revoked key's subscriptions are already gone.
					if (!isSuccess(status) && status !== 401 && status !== 404) return false;
				}
				delete data.subscriptionId;
				delete data.signingSecret;
				delete data.webhookUrl;
				delete data.events;
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const request: RawRequest = this.getRequestObject();
		if (!request.rawBody) await request.readRawBody();
		const response = this.getResponseObject();
		const saved = savedSubscription(this.getWorkflowStaticData('node'));
		const event =
			saved && request.rawBody
				? verifyEvent(
						request.rawBody,
						this.getHeaderData()['x-webhook-signature'],
						saved.signingSecret,
					)
				: null;
		if (!event) {
			response.status(401).end();
			return { noWebhookResponse: true };
		}
		if (!selectedEvents(this).includes(event.event)) {
			response.status(204).end();
			return { noWebhookResponse: true };
		}
		return { workflowData: [this.helpers.returnJsonArray([event])] };
	}
}
