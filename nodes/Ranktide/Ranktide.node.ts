import {
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
	type IExecuteFunctions,
	type INodeExecutionData,
	type INodeType,
	type INodeTypeDescription,
} from 'n8n-workflow';
import { runAction, type ActionInput } from './actions';
import { mapsFields, properties, prospectFields, WRITES } from './properties';

function readInput(context: IExecuteFunctions, operation: string, index: number): ActionInput {
	const param = (name: string, fallback: unknown = undefined): unknown =>
		context.getNodeParameter(name, index, fallback);
	const input: ActionInput =
		operation === 'createProspect'
			? Object.fromEntries(
					prospectFields.map(({ name, default: value }) => [name, param(name, value)]),
				)
			: { projectId: param('projectId') };
	if (input.includeMaps) {
		for (const { name } of mapsFields) input[name] = param(name, '');
	}
	if (WRITES.includes(operation)) input.requestId = param('requestId');
	if (operation === 'logChange') {
		input.text = param('text');
		input.pageUrl = param('pageUrl');
	}
	if (operation === 'submitIndexNow')
		input.urls = String(param('urls', ''))
			.split(/\r?\n/u)
			.map((url) => url.trim())
			.filter(Boolean);
	return input;
}

export class Ranktide implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Ranktide',
		name: 'ranktide',
		icon: { light: 'file:../../icons/ranktide.svg', dark: 'file:../../icons/ranktide.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"]}}',
		description: 'Read project data, record deployed changes, or start prospect snapshots',
		defaults: { name: 'Ranktide' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'ranktideApi', required: true }],
		properties,
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const result: INodeExecutionData[] = [];
		for (let index = 0; index < items.length; index++) {
			try {
				const operation = String(this.getNodeParameter('operation', index));
				const data = await runAction.call(
					this,
					operation,
					readInput(this, operation, index),
					index,
				);
				result.push({ json: { data }, pairedItem: { item: index } });
			} catch (error: unknown) {
				const failure =
					error instanceof NodeApiError || error instanceof NodeOperationError
						? error
						: new NodeOperationError(
								this.getNode(),
								error instanceof Error ? error : String(error),
								{
									itemIndex: index,
								},
							);
				if (!this.continueOnFail()) throw failure;
				result.push({ json: { error: failure.message }, pairedItem: { item: index } });
			}
		}
		return [result];
	}
}
