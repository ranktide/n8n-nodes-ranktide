import type {
	IDataObject,
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestMethods,
} from 'n8n-workflow';

/** The REST API is served from the app's own domain, white-labelled workspaces included. */
const API_ROOT = 'https://app.ranktide.io/api/v1';

export const isRecord = (value: unknown): value is IDataObject =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

export const isSuccess = (status: number) => status >= 200 && status < 300;

export interface RanktideResponse {
	status: number;
	data: IDataObject[string];
	/** Ranktide's explanation when it refused the request. */
	error?: string;
}

/**
 * Calls the Ranktide REST API with the node's credential. Redirects are not
 * followed, and every status comes back so the caller decides what fails.
 */
export async function ranktideRequest(
	this: IExecuteFunctions | IHookFunctions,
	method: IHttpRequestMethods,
	path: string,
	options: { body?: IDataObject; idempotencyKey?: string } = {},
): Promise<RanktideResponse> {
	const response: unknown = await this.helpers.httpRequestWithAuthentication.call(
		this,
		'ranktideApi',
		{
			method,
			url: `${API_ROOT}${path}`,
			headers: {
				Accept: 'application/json',
				...(options.idempotencyKey ? { 'Idempotency-Key': options.idempotencyKey } : {}),
			},
			body: options.body,
			json: true,
			disableFollowRedirect: true,
			returnFullResponse: true,
			ignoreHttpStatusErrors: true,
		},
	);
	const body = isRecord(response) && isRecord(response.body) ? response.body : {};
	return {
		status: isRecord(response) && typeof response.statusCode === 'number' ? response.statusCode : 0,
		data: body.data,
		error: typeof body.error_description === 'string' ? body.error_description : undefined,
	};
}
