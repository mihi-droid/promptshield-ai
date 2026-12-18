# Known limitations

- Rule matches identify patterns in text. A quoted security example can trigger a finding, and a suspicious instruction can receive a low score. Review the Evaluation page before relying on scanner results.
- Preprocessing inspects a bounded number of explicitly labeled encodings and a limited confusable mapping. Multilingual coverage currently consists of narrow instruction-override patterns. These checks do not cover arbitrary transformations or language variants.
- Evidence spans are available when the rule match can be verified against original text. Normalization-only and decoded matches can lack a source span.
- Suggested policy actions are advisory. A saved decision records the policy selected when saving. Older rows can lack decision and indicator metadata.
- Local model-output checks identify recognizable sensitive values, URLs, external Markdown images, and an optional exact protected phrase. They cannot determine whether a general response reveals confidential context or whether URLs transfer data.
- PDF scanning needs selectable text. Uploaded content is processed in the browser before extracted text is sent to the scan API. The upload and scan budgets limit inputs, but they do not replace an isolated parser service for hostile files.
- The API's rate budgets are per process and reset on restart. Durable rate limits and production load testing remain planned.
- Deployment verification requires applying the history migration, configuring the OAuth redirect, and running a two-account release smoke test.
