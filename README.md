# n8n-nodes-ranktide

Start [n8n](https://n8n.io/) workflows from events in your [Ranktide](https://ranktide.io) workspace, and read or record project data with the Ranktide REST API.

- [Installation](#installation)
- [Credentials](#credentials)
- [Ranktide Trigger](#ranktide-trigger)
- [Ranktide](#ranktide)
- [Example workflows](#example-workflows)
- [Resources](#resources)

## Installation

In n8n, open **Settings → Community nodes**, select **Install**, enter `n8n-nodes-ranktide`, and confirm. For queue mode or a manual install, follow n8n's [community node installation guide](https://docs.n8n.io/integrations/community-nodes/installation/).

## Credentials

In Ranktide, create an API key under **Settings → API keys** and turn on the permissions your workflow needs:

| Permission                    | Needed for                                     |
| ----------------------------- | ---------------------------------------------- |
| Allow webhook subscriptions   | Ranktide Trigger (workspace owner or admin)    |
| Allow REST writes             | Log Change, Submit IndexNow URLs               |
| Allow paid prospect snapshots | Create Prospect Snapshot with a credit maximum |

Reading project data needs no extra permission. In n8n, add the key as a **Ranktide API** credential. n8n checks it by listing the key's projects.

## Ranktide Trigger

Select one or more events, then activate the workflow. The trigger subscribes itself in Ranktide with a new signing secret, and the subscription appears under **Settings → Organization → Webhooks**. Deactivate the workflow to remove it.

Each delivery is checked against its `X-Webhook-Signature` header and the original request body. Unsigned, modified or stale requests are refused with HTTP 401, and events you did not select are ignored. Use the event's `id` to skip a delivery you have already handled.

Ranktide only sends events to public HTTPS addresses. If n8n runs behind a reverse proxy or on your own machine, set n8n's `WEBHOOK_URL` to its public HTTPS address. A workspace can have five webhook endpoints, and each active trigger uses one. Listening for a test event in the editor uses another until the test ends.

Events:

- AI visibility drops, contradicted AI facts and broken cited pages
- Ranking drops, map ranking drops, page SEO regressions and pages that left Google's index
- New critical audit issues
- New Google reviews, rejected review replies, automatic review replies, and Business Profile changes, standing changes and rejected posts
- Post series batches drafted, and paused post series
- Client approvals and requested changes
- New prospect leads and viewed prospect snapshots
- Verified wins
- Published, reverted and failed fixes, and new fix pull requests
- Low credit balance

## Ranktide

| Operation                | What it does                                                                                                                                                                                                                                             |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Get Project Summary      | Returns one project the key can read.                                                                                                                                                                                                                    |
| List Approved Fixes      | Lists the project's approved fixes. Uses no credits.                                                                                                                                                                                                     |
| Log Change               | Records a live change in **Changes & impact**. Requires an idempotency key, such as the deploy ID, so a retry is not recorded twice.                                                                                                                     |
| Submit IndexNow URLs     | Sends changed URLs, one per line, to IndexNow. IndexNow must already be set up for the project. Requires an idempotency key.                                                                                                                             |
| Create Prospect Snapshot | With a maximum of zero credits and no provider budget, returns a free quote. To start the snapshot, keep the same options, enter the approved maximum and a stable retry key, such as the CRM deal ID. Optional competitor website and Google Maps grid. |

The project ID is in the project's address in Ranktide. See the [Ranktide API documentation](https://ranktide.io/docs/api) for the fields each operation returns.

## Example workflows

Ready-to-import workflows for CRM leads, client feedback, site issue alerts, deploy records, Google review triage and verified wins are listed in the [automation recipes](https://ranktide.io/docs/integrations#automation-recipes).

## Resources

- [Ranktide integrations](https://ranktide.io/docs/integrations)
- [Ranktide API](https://ranktide.io/docs/api)
- [n8n community nodes](https://docs.n8n.io/integrations/#community-nodes)

## License

[MIT](LICENSE)
