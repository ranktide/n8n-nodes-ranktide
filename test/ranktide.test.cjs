// Runs against the build: `npm run build && npm test`.
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const { test } = require('node:test');
const { Ranktide } = require('../dist/nodes/Ranktide/Ranktide.node.js');
const { RanktideTrigger } = require('../dist/nodes/RanktideTrigger/RanktideTrigger.node.js');
const { verifyEvent } = require('../dist/nodes/RanktideTrigger/signature.js');

const API = 'https://app.ranktide.io/api/v1';
const HOOK = 'https://n8n.example.net/webhook/7d0c/webhook';
const node = {
	id: 'node',
	name: 'Ranktide',
	type: 'ranktide',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};
const event = { id: 'delivery-1', event: 'rank.dropped', data: { projectId: 'site' } };
const body = Buffer.from(JSON.stringify(event, null, 1));
const now = Date.now();
const sign = (secret, bytes = body, seconds = Math.floor(now / 1_000)) =>
	`t=${seconds},v1=${createHmac('sha256', secret).update(`${seconds}.`).update(bytes).digest('hex')}`;

/** Stands in for Ranktide: records each request and answers with the next reply. */
function api(...replies) {
	const calls = [];
	const httpRequestWithAuthentication = async (credential, options) => {
		calls.push({ credential, ...options });
		return replies.shift() ?? { statusCode: 200, body: { data: {} } };
	};
	return {
		calls,
		helpers: {
			httpRequestWithAuthentication,
			returnJsonArray: (rows) => rows.map((json) => ({ json })),
		},
	};
}

function trigger({ staticData = {}, url = HOOK, events = ['rank.dropped'], replies = [] } = {}) {
	const { calls, helpers } = api(...replies);
	const context = {
		getNode: () => node,
		getNodeWebhookUrl: () => url,
		getNodeParameter: () => events,
		getWorkflowStaticData: () => staticData,
		helpers,
	};
	const methods = new RanktideTrigger().webhookMethods.default;
	const receive = async (signature) => {
		let status;
		const result = await RanktideTrigger.prototype.webhook.call({
			...context,
			getRequestObject: () => ({ rawBody: body }),
			getResponseObject: () => ({ status: (value) => ((status = value), { end() {} }) }),
			getHeaderData: () => ({ 'x-webhook-signature': signature }),
		});
		return { status, result };
	};
	return {
		calls,
		staticData,
		checkExists: () => methods.checkExists.call(context),
		create: () => methods.create.call(context),
		delete: () => methods.delete.call(context),
		receive,
	};
}

function action(params, ...replies) {
	const { calls, helpers } = api(...replies);
	const run = (overrides = {}) =>
		new Ranktide().execute.call({
			getNode: () => node,
			getInputData: () => [{ json: {} }],
			getNodeParameter: (name, _index, fallback) => ({ ...params, ...overrides })[name] ?? fallback,
			continueOnFail: () => false,
			helpers,
		});
	return { calls, run };
}

void test('accepts signed bytes, and rejects a reordered or stale delivery', () => {
	assert.deepEqual(verifyEvent(body, sign('secret'), 'secret', now), event);
	assert.equal(
		verifyEvent(Buffer.from(JSON.stringify(event)), sign('secret'), 'secret', now),
		null,
	);
	assert.equal(verifyEvent(body, sign('secret'), 'secret', now + 302_000), null);
});

void test('activation subscribes with a fresh secret, and only selected events start the workflow', async () => {
	const hook = trigger({
		events: ['rank.dropped', 'local_review.created'],
		replies: [{ statusCode: 201, body: { data: { id: 'sub-1' } } }],
	});

	assert.equal(await hook.create(), true);

	const [subscribe] = hook.calls;
	assert.equal(subscribe.credential, 'ranktideApi');
	assert.equal(subscribe.url, `${API}/webhook-subscriptions/n8n`);
	assert.deepEqual(subscribe.body.events, ['rank.dropped', 'local_review.created']);
	assert.equal(subscribe.body.url, HOOK);
	assert.match(subscribe.body.signingSecret, /^[a-f0-9]{64}$/u);
	assert.equal(hook.staticData.subscriptionId, 'sub-1');
	const secret = hook.staticData.signingSecret;
	assert.equal(secret, subscribe.body.signingSecret);

	assert.deepEqual((await hook.receive(sign(secret))).result.workflowData, [[{ json: event }]]);
	assert.equal((await hook.receive(sign('another-secret'))).status, 401);
	const unselected = trigger({ staticData: hook.staticData, events: ['page.left_index'] });
	assert.equal((await unselected.receive(sign(secret))).status, 204);
});

void test('re-subscribes when the subscription is gone or the URL or events changed', async () => {
	const staticData = {
		subscriptionId: 'sub-1',
		signingSecret: 'a'.repeat(64),
		webhookUrl: HOOK,
		events: 'rank.dropped',
	};
	assert.equal(await trigger({ staticData }).checkExists(), true);
	assert.equal(
		await trigger({ staticData, replies: [{ statusCode: 404, body: {} }] }).checkExists(),
		false,
	);
	const moved = trigger({ staticData, url: 'https://n8n.example.net/webhook-test/7d0c/webhook' });
	assert.equal(await moved.checkExists(), false);
	assert.equal(await trigger({ staticData, events: ['page.left_index'] }).checkExists(), false);
	assert.equal(moved.calls.length, 0);

	const hook = trigger({ staticData: { ...staticData } });
	assert.equal(await hook.delete(), true);
	assert.equal(hook.calls[0].url, `${API}/webhook-subscriptions/n8n/sub-1/unsubscribe`);
	assert.deepEqual(hook.staticData, {});
});

void test('keeps Ranktide writes scoped to one project and sends the same retry key', async () => {
	const step = action({
		operation: 'submitIndexNow',
		projectId: 'shop',
		requestId: 'deploy-5',
		urls: 'https://example.net/cameras\n',
	});

	await step.run();
	await step.run();

	assert.deepEqual(step.calls[0], step.calls[1]);
	assert.equal(step.calls[0].url, `${API}/projects/shop/indexnow`);
	assert.deepEqual(step.calls[0].body, { urls: ['https://example.net/cameras'] });
	assert.equal(step.calls[0].headers['Idempotency-Key'], 'deploy-5');
	await assert.rejects(step.run({ operation: 'logChange', requestId: '' }), /idempotency key/u);
	assert.equal(step.calls.length, 2);
});

void test('quotes prospects without a retry key and starts runs only with a supplied cap and key', async () => {
	const step = action({
		operation: 'createProspect',
		domain: 'example.net',
		locationCode: 2840,
		languageCode: 'en',
	});

	await step.run({ maxCostCredits: 0 });
	await assert.rejects(step.run({ maxCostCredits: 120 }), /idempotency key/u);
	await step.run({ maxCostCredits: 120, requestId: 'crm-deal-17' });

	assert.equal(step.calls.length, 2);
	assert.equal(step.calls[0].url, `${API}/prospect-snapshots`);
	assert.equal(step.calls[0].headers['Idempotency-Key'], undefined);
	assert.equal(step.calls[1].headers['Idempotency-Key'], 'crm-deal-17');
	assert.deepEqual(JSON.parse(JSON.stringify(step.calls[1].body)), {
		domain: 'example.net',
		locationCode: 2840,
		languageCode: 'en',
		maxCostCredits: 120,
		maxProviderUsd: 0,
	});
});

void test('includes Maps and competitor options in a snapshot quote', async () => {
	const step = action({
		operation: 'createProspect',
		domain: 'bookshop.example',
		locationCode: 2840,
		languageCode: 'en',
		includeMaps: true,
		businessName: 'Bookshop',
		city: 'New York',
		competitorDomain: 'another-bookshop.example',
		maxCostCredits: 0,
	});

	await step.run();

	const { includeMaps, businessName, city, competitorDomain, maxCostCredits } = step.calls[0].body;
	assert.deepEqual(
		{ includeMaps, businessName, city, competitorDomain, maxCostCredits },
		{
			includeMaps: true,
			businessName: 'Bookshop',
			city: 'New York',
			competitorDomain: 'another-bookshop.example',
			maxCostCredits: 0,
		},
	);
});
