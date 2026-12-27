---
name: klariqo
description: "Use when working with Klariqo: connecting a VICIdial or Genesys
  Cloud dialer, retrieving or verifying signed call records (vCons), setting up
  or verifying compliance export webhooks, keeping lead records via the API,
  adding Klariqo lead records to a web form or landing page,
  configuring Call QA scorecards, troubleshooting dialer connection tests, or
  explaining billing and usage statements. Read this before giving setup or
  verification advice for Klariqo."
metadata:
  mintlify-proj: klariqo
  version: "1.0"
---

## Product summary

Klariqo is a layer on top of an existing dialer (VICIdial or Genesys Cloud). It does not replace the dialer, campaigns, or agents. For each recorded, in-scope call it successfully processes, it produces a **signed call record** (a JWS-signed IETF vCon with transcript and recording fingerprint). Optional **Call QA** scores calls against a scorecard. Optional **lead records** and **compliance export webhooks** extend the evidence trail. Primary docs: https://docs.klariqo.com (full page index: https://docs.klariqo.com/llms.txt).

Key surfaces: dashboard (Settings > Evidence export for webhooks; Settings > API keys, or Lead records > API keys on accounts that also have calls; Billing > Usage statement), public verifier at verify.klariqo.com (runs in-browser), lead-record API at `https://klr-api.klariqo.com/v1/klr/...`.

## When to use

- User asks how to connect VICIdial or Genesys Cloud for recording review, QA, or signed records.
- User needs to verify a `.vcon.json` record, a signature, or a DigiCert timestamp.
- User is building or debugging a webhook receiver for compliance exports.
- User wants to add Klariqo to a website, landing page or lead form, so each lead carries a record link.
- User wants to keep lead records from their own server via API key.
- User asks about QA scorecards, why a call wasn't scored, or how calls are charged.
- User hits a failed "Test connection" result on a dialer.

Do not use this skill for voice AI build-outs beyond what the docs cover. VICIdial voice AI is set up with Klariqo staff, not self-serve.

## Quick reference

| Task | Where / how |
|---|---|
| Connect VICIdial (records/QA) | Create API user `klariqo_qa`: User Level 7+, View Reports, Agent API Access, Modify Leads = 1. Use HTTPS URL. Run Test connection. |
| Webhook endpoint | Settings > Evidence export > add HTTPS URL > copy secret (shown once) > Verify endpoint > Turn on delivery |
| Webhook headers | `webhook-id`, `webhook-timestamp`, `webhook-signature` (`v1,<base64>`); secret `whsec_...` |
| Add lead records to a form | Paste the account's line in `<head>` on the homepage and the form page, then pass `klr_url` and `klr_status` along with the lead. Confirm that each buyer accepts the two fields before adding them to its request. Follow https://docs.klariqo.com/lead-records/add-to-your-form.md |
| Lead record API key | Settings > API keys > New key (Lead records > API keys on accounts that also have calls; starts `klq_`, shown once). Header: `Authorization: Bearer klq_...` |
| Phone match (free) | `POST /v1/klr/<id-or-encoded-link>/match` body `{"phone": "+1..."}` |
| Keep lead record | `POST /v1/klr/<id>/retain` with a UUID `Idempotency-Key` per keep |
| Download evidence | `GET /v1/klr/<id>/export` returns zip |
| Verify a record | verify.klariqo.com (browser, nothing uploaded) |
| Usage statement | Billing > Usage statement > Download PDF or CSV |
| Record ID prefix | `KCR-` for call records; `KLR-` display IDs for lead records |

## Decision guidance

| When | Choose |
|---|---|
| Only want call records and/or QA, no AI on calls | VICIdial API + recordings path (default, no SIP). Connect VICIdial. |
| Genesys Cloud shop | Connect Genesys Cloud with a read-only OAuth client created by an admin |
| Want AI voice agent on VICIdial | Voice AI setup via Klariqo team (not self-serve), `connect-vicidial-voice` |
| Want records pushed to your system | Compliance export webhook (pointer + short-lived download link) |
| Want to pull a specific record on demand | Dashboard download or lead-record `/export` API |
| Lead arrives from a form and must be preserved | Lead records keep-by-API; accept lead first, retry keep on `timestamp_pending` |
| Need to know if a recording is authentic | Verify signature in verifier; then hash audio separately (verifier does NOT check audio) |
| Need proof of time | Verify DigiCert RFC 3161 timestamp separately (verify-the-timestamp) |

## Workflow

1. **Identify the task category** (dialer setup, record verification, webhook, lead API, QA, billing) and read the matching docs page via llms.txt.
2. **Check preconditions.** Connection tests need the VICIdial API user with exact permissions. QA needs an active scorecard and positive balance. Webhooks need a verified endpoint before delivery.
3. **Make changes in the right place.** Dashboard settings are not editable through docs; give the user exact click paths and let them perform admin actions and copy secrets.
4. **Handle secrets carefully.** Webhook signing secrets and `klq_` keys are shown once. Never ask a user to paste them into chat; tell them to store them in a secret manager.
5. **Verify.** Run the checks in the checklist below, then report what passed and what needs human action.

## Common gotchas

- **Verify webhooks against the raw body.** Parsing then re-serializing JSON breaks the signature. Check the timestamp skew and reject duplicate `webhook-id`s.
- **Webhook signature and record signature are separate.** Verify the webhook first, then verify the downloaded vCon.
- **Verifier scope.** It checks JWS validity and certificate match to Klariqo's published production certificate. It does NOT check audio. To check audio, SHA-512 the file, base64url-encode unpadded, prefix `sha512-`, compare to `content_hash`.
- **"Signature valid" + "certificate does not match"** does not attribute the record to Klariqo. Report it as unresolved, not as forged.
- **Modify Leads is required** for VICIdial API users. Without it, calls don't become records. The permission also allows lead changes, which should be disclosed.
- **Plain HTTP dialer URLs** require explicit owner acceptance and expose credentials and audio. Recommend HTTPS.
- **`klr_url` missing at the buyer** usually means a server, schema or CRM step dropped fields it didn't know. Check `klr_status` first, then add both fields to the step that drops them. A tag manager can't install the line.
- **Lead keep retries** must reuse the same `Idempotency-Key`. Generate one UUID per keep and reuse it on every retry. A `409 operation_conflict` means the key was used for a different record.
- **`price_changed` pauses all keeps**, including free ones, until the owner approves on the API keys tab.
- **Calls are charged only when they are conversations.** Unknown VICIdial dial statuses are recorded but not charged. Charges settle about an hour after the last leg arrives, so balances lag calls.
- **Under 10 seconds is free** and does not consume free calls.
- **QA-related content is not in the signed record.** QA results live in the account, not the downloadable vCon.
- **Compliance claims:** Klariqo is not HIPAA or PCI compliant and does not offer PII redaction. Do not advise that it is. Legal consent remains the customer's responsibility.
- **Standard status:** vCon is an IETF Internet-Draft, not an RFC. Do not describe it as ratified.

## Verification checklist

- [ ] Relevant docs page read via docs.klariqo.com or llms.txt; answer cites it.
- [ ] Dialer steps include exact permissions and HTTPS URL; Test connection is the final gate.
- [ ] Webhook code verifies `webhook-signature` over `id.timestamp.rawbody` with `whsec_` secret before any processing, and dedupes by `webhook-id`.
- [ ] Record verification reports signature result and certificate match separately; audio checked separately if claimed.
- [ ] Lead API calls send bearer key from server only; retries reuse `Idempotency-Key`.
- [ ] No secrets, keys, or call content pasted into outputs or logs.
- [ ] Claims about compliance, standards status, and proof stay within what the docs state.

## Resources

- Full page index: https://docs.klariqo.com/llms.txt
- How Klariqo works: https://docs.klariqo.com/start-here/how-klariqo-works
- Verify webhook signatures: https://docs.klariqo.com/compliance-export-webhooks/verify-signatures
- Add lead records to your form: https://docs.klariqo.com/lead-records/add-to-your-form
- Keep lead records by API: https://docs.klariqo.com/lead-records/keep-by-api
- What a record proves: https://docs.klariqo.com/compliance-records/evidence-boundary
