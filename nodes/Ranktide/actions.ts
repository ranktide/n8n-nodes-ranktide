import {
	NodeApiError,
	NodeOperationError,
	type IDataObject,
	type IExecuteFunctions,
} from 'n8n-workflow';
import { isRecord, isSuccess, ranktideRequest } from '../shared/transport';

/** The step's inputs for one item, read from its parameters. */
export type ActionInput = Record<string, unknown>;

const optionalText = (value: unknown) =>
	typeof value === 'string' && value.trim() ? value.trim() : undefined;

async function call(
	this: IExecuteFunctions,
	itemIndex: number,
	path: string,
	write?: { body: IDataObject; key?: string },
): Promise<IDataObject[string]> {
	const response = await ranktideRequest.call(
		this,
		write ? 'POST' : 'GET',
		path,
		write ? { body: write.body, idempotencyKey: write.key } : {},
	);
	if (!isSuccess(response.status))
		throw new NodeApiError(
			this.getNode(),
			{},
			{
				itemIndex,
				httpCode: String(response.status),
				message: `Ranktide returned HTTP ${response.status}. Check the project, key permissions, and payload.`,
				description: response.error,
			},
		);
	return response.data;
}

async function createProspect(this: IExecuteFunctions, input: ActionInput, itemIndex: number) {
	const fail = (message: string) => new NodeOperationError(this.getNode(), message, { itemIndex });
	if (input.maxCostCredits == null || input.maxCostCredits === '')
		throw fail('Enter a maximum credit cost. Use 0 to request a quote.');
	const maxCostCredits = Number(input.maxCostCredits);
	const maxProviderUsd = Number(input.maxProviderUsd || 0);
	const includeMaps = input.includeMaps === true || input.includeMaps === 'true';
	const businessName = optionalText(input.businessName);
	const city = optionalText(input.city);
	if (includeMaps && (!businessName || !city))
		throw fail('Enter the business name and city to include Google Maps.');
	const requestId = typeof input.requestId === 'string' ? input.requestId : '';
	if ((maxCostCredits > 0 || maxProviderUsd > 0) && !requestId)
		throw fail('Enter a stable idempotency key, such as the CRM deal ID.');
	return call.call(this, itemIndex, '/prospect-snapshots', {
		key: requestId,
		body: {
			domain: String(input.domain ?? ''),
			locationCode: Number(input.locationCode),
			languageCode: String(input.languageCode ?? ''),
			maxCostCredits,
			maxProviderUsd,
			businessName,
			city,
			competitorDomain: optionalText(input.competitorDomain),
			includeMaps: includeMaps || undefined,
		},
	});
}

/** Runs one operation for one item. Writes need a retry key so a rerun is safe. */
export async function runAction(
	this: IExecuteFunctions,
	operation: string,
	input: ActionInput,
	itemIndex: number,
): Promise<IDataObject[string]> {
	const fail = (message: string) => new NodeOperationError(this.getNode(), message, { itemIndex });
	if (operation === 'createProspect') return createProspect.call(this, input, itemIndex);
	const project = `/projects/${encodeURIComponent(String(input.projectId ?? ''))}`;
	if (operation === 'getProject') {
		const projects = await call.call(this, itemIndex, '/projects');
		const rows = Array.isArray(projects)
			? projects
			: isRecord(projects) && Array.isArray(projects.items)
				? projects.items
				: [];
		const found = rows.find((row) => isRecord(row) && row.id === input.projectId);
		if (!isRecord(found)) throw fail('That project is not available to this key.');
		return found;
	}
	if (operation === 'listFixes')
		return call.call(this, itemIndex, `${project}/fixes?state=approved`);
	if (!input.requestId || typeof input.requestId !== 'string')
		throw fail('Enter a stable idempotency key, such as the deploy ID.');
	if (operation === 'logChange')
		return call.call(this, itemIndex, `${project}/work-log`, {
			body: { text: String(input.text ?? ''), pageUrl: optionalText(input.pageUrl) },
			key: input.requestId,
		});
	if (operation === 'submitIndexNow')
		return call.call(this, itemIndex, `${project}/indexnow`, {
			body: { urls: Array.isArray(input.urls) ? input.urls.map(String) : [] },
			key: input.requestId,
		});
	throw fail('Unknown Ranktide action.');
}
