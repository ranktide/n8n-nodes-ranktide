import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class RanktideApi implements ICredentialType {
	name = 'ranktideApi';

	displayName = 'Ranktide API';

	icon: Icon = {
		light: 'file:../icons/ranktide.svg',
		dark: 'file:../icons/ranktide.dark.svg',
	};

	documentationUrl = 'https://ranktide.io/docs/api';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description:
				'Create a key in Ranktide under Settings → API keys. For the trigger, turn on Allow webhook subscriptions.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: { Authorization: '=Bearer {{$credentials.apiKey}}' },
		},
	};

	test: ICredentialTestRequest = {
		request: { baseURL: 'https://app.ranktide.io/api/v1', url: '/projects' },
	};
}
