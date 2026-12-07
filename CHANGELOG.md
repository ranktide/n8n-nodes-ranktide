# Changelog

## 1.3.0

- New trigger event, Automatic Review Replies: fires when a reply to a 4 or 5 star Google review was sent without someone approving it, or could not be sent, with the reply and its state.

## 1.2.0

- New trigger events for Business Profile post series that keep themselves going. Post Series Batches Drafted fires when a series has drafted its next batch, which waits for approval. Paused Post Series fires when a series stops drafting new batches, with the reason.

## 1.1.0

- New trigger event, Map Ranking Drops: fires when a scheduled map check finds a business's local rankings fell past the thresholds set on its tracker.

## 1.0.0

- The Ranktide Trigger subscribes itself when you activate a workflow and unsubscribes when you deactivate it. It uses the Ranktide API credential, so there is no webhook URL to paste into Ranktide and no signing secret to copy.
- Choose one or more events in the trigger.
- Removed the Ranktide webhook signing secret credential. Workflows built with 0.2.0 need the Ranktide Trigger added again.
- Rewritten in TypeScript with the n8n node CLI.

## 0.2.0

- Ranktide action node: get a project summary, list approved fixes, log a change, submit IndexNow URLs, and quote or start a prospect snapshot.
- Ranktide Trigger that verified events sent to a webhook URL added by hand in Ranktide.
