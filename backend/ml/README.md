# PENJAGA hybrid incident classification

New approved reports can now contribute explicit chief-confirmed category labels to automatic background retraining. Batches are evaluated before activation; demo records and model predictions are excluded. Operational models remain private in PostgreSQL rather than modifying the tracked baseline file. See [automatic learning](../../docs/testing/AUTOMATIC_LEARNING.md).

User-facing model/NLP management has been removed. Classification runs after report submission and appears as a simple category/risk summary. Maintainers train with `npm run train:nlp`; see [data provenance, split and evaluation](../../docs/testing/AUTOMATIC_CLASSIFICATION.md). The current saved artifact is trained on 1,576 of 2,000 disclosed synthetic examples, with 424 grouped development examples kept out of model counts.

`nlpService.js` loads active database categories and the versioned model in `model/nlp-model.json`. `textModel.js` validates the multinomial Naive Bayes count format and preprocessing version before inference. `reportAnalysis.js` combines predictions with configured keywords and source-context rules. Missing or incompatible models fall back to rules with an explicit source-check finding.

The pipeline distinguishes reported, suspected, negated, drill and unclear events, retaining exact source spans. `eventDialogue.js` asks optional bounded questions; answers are validated against the original narrative, selected post and offered question sequence. Answers do not rewrite the original report or prove a physical location.

`npm run train:nlp` replaces the local count model using synthetic training samples. The runtime reloads changed model files. Confidence denotes an uncalibrated relative model score or keyword coverage; it is not an incident probability. Independent labelled operational evaluation is still required.

## Persistence

Reports are committed with a durable local-analysis job. The local worker persists classification, evidence and deduplicated conservative notifications in one transaction. Before saving, it checks the narrative/post/clarification hash again. All analysis runs locally; no report text is sent to an external service.
