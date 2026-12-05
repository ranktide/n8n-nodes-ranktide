import type { INodeProperties } from 'n8n-workflow';

export const READS = ['getProject', 'listFixes'];
export const WRITES = ['logChange', 'submitIndexNow'];
const PROSPECT = ['createProspect'];

const showFor = (operation: string[]) => ({ show: { operation } });

const prospectInputs: INodeProperties[] = [
	{
		displayName: 'Website',
		name: 'domain',
		type: 'string',
		required: true,
		default: '',
	},
	{
		displayName: 'Country Code',
		name: 'locationCode',
		type: 'number',
		required: true,
		default: 0,
		description: 'Enter the DataForSEO country code for this market',
	},
	{
		displayName: 'Language Code',
		name: 'languageCode',
		type: 'string',
		required: true,
		default: '',
		description: 'Enter a language supported in the chosen country, such as en',
	},
	{
		displayName: 'Maximum Credits',
		name: 'maxCostCredits',
		type: 'number',
		required: true,
		default: 0,
		typeOptions: { minValue: 0 },
		description: 'Use zero with no provider budget to get a free quote',
	},
	{
		displayName: 'Maximum DataForSEO USD',
		name: 'maxProviderUsd',
		type: 'number',
		default: 0,
		typeOptions: { minValue: 0, numberPrecision: 4 },
		description: 'Set a limit only if your workspace uses its own DataForSEO account',
	},
	{
		displayName: 'Retry Key',
		name: 'requestId',
		type: 'string',
		default: '',
		description: 'Required to start a snapshot. Use a stable CRM record or event ID.',
	},
	{
		displayName: 'Competitor Website',
		name: 'competitorDomain',
		type: 'string',
		default: '',
		description: 'Optional site to compare in the snapshot',
	},
	{
		displayName: 'Include Google Maps',
		name: 'includeMaps',
		type: 'boolean',
		default: false,
		description: 'Whether to add a 3 × 3 ranking grid and include it in the cost estimate',
	},
];
export const prospectFields = prospectInputs.map(
	(field): INodeProperties => ({ ...field, displayOptions: showFor(PROSPECT) }),
);

export const mapsFields: INodeProperties[] = [
	{ displayName: 'Business Name', name: 'businessName' },
	{ displayName: 'City', name: 'city' },
].map(
	(field): INodeProperties => ({
		...field,
		type: 'string',
		required: true,
		default: '',
		displayOptions: { show: { operation: PROSPECT, includeMaps: [true] } },
	}),
);

export const properties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		default: 'getProject',
		options: [
			{
				name: 'Create Prospect Snapshot',
				value: 'createProspect',
				action: 'Quote or start a prospect snapshot',
				description: 'Uses the approved maximum set in this step',
			},
			{
				name: 'Get Project Summary',
				value: 'getProject',
				action: 'Get a project summary',
			},
			{
				name: 'List Approved Fixes',
				value: 'listFixes',
				action: 'List approved fixes',
			},
			{ name: 'Log Change', value: 'logChange', action: 'Log a change' },
			{
				name: 'Submit IndexNow URLs',
				value: 'submitIndexNow',
				action: 'Notify search engines of changed pages',
			},
		],
	},
	{
		displayName: 'Project ID',
		name: 'projectId',
		type: 'string',
		default: '',
		required: true,
		displayOptions: showFor([...READS, ...WRITES]),
	},
	{
		displayName: 'Idempotency Key',
		name: 'requestId',
		type: 'string',
		default: '',
		required: true,
		displayOptions: showFor(WRITES),
	},
	{
		displayName: 'Change',
		name: 'text',
		type: 'string',
		default: '',
		required: true,
		displayOptions: showFor(['logChange']),
	},
	{
		displayName: 'Page URL',
		name: 'pageUrl',
		type: 'string',
		default: '',
		displayOptions: showFor(['logChange']),
	},
	{
		displayName: 'URLs (One per Line)',
		name: 'urls',
		type: 'string',
		typeOptions: { rows: 4 },
		default: '',
		displayOptions: showFor(['submitIndexNow']),
	},
	...prospectFields,
	...mapsFields,
];
