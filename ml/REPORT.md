# Model evaluation

Positive means spam or smishing. The classifier results use a fixed wording probability threshold of 0.50. The final table measures the combined headline. The app combines wording with two local rules for its headline. The hybrid architecture and thresholds were fixed before testing.

## Split and method

Both archives were combined before splitting. We retained one representative per normalized template (digits and HTTP URLs folded, punctuation simplified), dropping conflicting-label groups and empty keys. Similar campaign variants may still cross splits. This estimates within-corpus performance, not future fraud prevalence.

- Fit — 3825 unique messages, 600 positive.
- Calibration — 883 unique messages, 139 positive.
- Test — 1177 unique messages, 185 positive.

The historical stratified split uses seeds 42 and 43. All revised models add 300 authored synthetic transactional messages to fitting only. Calibration and historical test membership are unchanged. The previous hybrid is reconstructed with the original training recipe. An independently written set of 100 ordinary messages from different fictional senders measures transactional false positives. Both test sets were reserved from fitting, calibration and model selection. Vocabulary, document frequency and classifier weights see the fit split only. Logistic models use held-out sigmoid calibration. NB uses its native posterior. All models receive the same split. The hybrid uses unigrams, word pairs and within-word character trigrams and four-grams, sublinear term counts and L2 normalization.

## Held-out results

Values below are truncated to six decimal places. Full precision is in app/data/metrics.json.

| Model | Precision | Recall | F1 | ROC-AUC | Brier | ECE | Log loss |
|---|---:|---:|---:|---:|---:|---:|---:|
| Previous hybrid | 0.966480 | 0.935135 | 0.950549 | 0.994867 | 0.011168 | 0.006566 | 0.044023 |
| Word NB | 0.975903 | 0.875675 | 0.923076 | 0.993177 | 0.016603 | 0.011469 | 0.061941 |
| Word logistic | 0.961325 | 0.940540 | 0.950819 | 0.992998 | 0.013267 | 0.009089 | 0.052041 |
| Raw hybrid | 0.961325 | 0.940540 | 0.950819 | 0.995215 | 0.011535 | 0.006293 | 0.043718 |
| Calibrated hybrid | 0.961325 | 0.940540 | 0.950819 | 0.995259 | 0.011706 | 0.004810 | 0.044019 |

Shipped model confusion matrix (rows actual ordinary/positive, columns predicted ordinary/positive): [[985, 7], [11, 174]].

Calibration uses ten equal-width bins. ECE weights each nonempty bin's probability–frequency gap by its share of the test set. Lower Brier and ECE are better.

| Probability interval | Messages | Mean probability | Positive fraction |
|---|---:|---:|---:|
| 0.0–0.1 | 981 | 0.004151 | 0.006116 |
| 0.1–0.2 | 5 | 0.120529 | 0.200000 |
| 0.2–0.3 | 5 | 0.228308 | 0.400000 |
| 0.3–0.4 | 3 | 0.354967 | 0.333333 |
| 0.4–0.5 | 2 | 0.452647 | 0.500000 |
| 0.5–0.6 | 2 | 0.560811 | 0.500000 |
| 0.6–0.7 | 3 | 0.622579 | 0.666666 |
| 0.7–0.8 | 6 | 0.729102 | 0.500000 |
| 0.8–0.9 | 5 | 0.845947 | 0.800000 |
| 0.9–1.0 | 165 | 0.996738 | 0.993939 |

## Robustness

Recall on the same held-out positives, with one deterministic transformation at a time. Drop = clean recall minus perturbed recall for that model. The raw hybrid was trained and calibrated without normalization. Letter spacing can merge neighboring words.

| Evasion | Raw recall | Raw drop | Normalized recall | Normalized drop |
|---|---:|---:|---:|---:|
| Clean | 0.940540 | 0.000000 | 0.940540 | 0.000000 |
| Full-width letters | 0.313513 | 0.627027 | 0.940540 | 0.000000 |
| Zero-width spaces | 0.178378 | 0.762162 | 0.940540 | 0.000000 |
| Cyrillic lookalikes | 0.735135 | 0.205405 | 0.940540 | 0.000000 |
| Leetspeak | 0.881081 | 0.059459 | 0.940540 | 0.000000 |
| Spaced letters | 0.486486 | 0.454054 | 0.924324 | 0.016216 |

## Transactional false positives

Each item is an authored synthetic example of legitimate service traffic. A false positive is a wording probability of at least 0.50. These counts do not measure real-world prevalence.

| Model | Flagged ordinary | Total | False-positive rate |
|---|---:|---:|---:|
| Previous hybrid | 24 | 100 | 0.240000 |
| Calibrated hybrid | 2 | 100 | 0.020000 |

Historical metrics that worsened after retraining: precision, Brier score.
Previous confusion matrix: [[986, 6], [12, 173]].

## Limits

English SMS only. UCI was published in 2011 and Mishra–Soni in 2022. Promotions count as positives. A legitimate bank alert may score high, and a quiet request from a supposed relative may score low. Sender identity, current campaigns, chat and email accuracy have not been validated. Calibration reflects this historical split. Links and drill annotations are separate from classifier weights.

Export size: 321109 bytes gzipped.

## Three-signal headlines

The 70 drill scenarios and the review messages were used while writing the rules. The drill counts describe development performance. Neither held-out set was used to write or tune the rules. Historical positives include spam as well as smishing. All 100 held-out transactional notices are authored legitimate messages.

| Set | Actual label | Likely scam | Worth a second look | Looks ordinary | Too little supported text to score |
|---|---|---:|---:|---:|---:|
| Drill (development) | Scam / positive | 2 | 30 | 3 | 0 |
| Drill (development) | Legitimate | 0 | 2 | 33 | 0 |
| Historical held-out | Scam / positive | 17 | 157 | 11 | 0 |
| Historical held-out | Legitimate | 1 | 8 | 983 | 0 |
| Transactional held-out | Scam / positive | 0 | 0 | 0 | 0 |
| Transactional held-out | Legitimate | 0 | 4 | 96 | 0 |

Drill scams missed by all three checks: 3. Those reveals explain the miss and show the annotated clues.
