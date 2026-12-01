# Second Glance

An English-language message checker and five-message scam-spotting drill. Paste a text, chat or short email to see what deserves a second look before replying. The app runs on the device and works offline after first load.

**Try it: https://arasakaxx.github.io/second-glance/**

![Mossparcel delivery-fee result with wording, links and requests shown separately](screenshots/result-desktop.png)

[Watch the 3-minute walkthrough with English captions](https://youtu.be/Mpb6ZMlJzks) · [45-second offline demo](demo/second-glance.mp4) · [Mobile result](screenshots/result-mobile.png) · [All six examples](screenshots/check-desktop.png) · [Practice on a phone](screenshots/drill-mobile.png)

## Run it

From the directory containing this project:

```sh
cd second-glance
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open **http://127.0.0.1:8000/**. Try **Delivery fee**, then **Family number**. In the first, the suspect address and payment request agree. In the second, a change of number raises a concern even though the wording model scores the message low.

## Check a message

Each signal gets one vote. Two or three votes yield **Likely scam**, one yields **Worth a second look**, and zero yields **Looks ordinary**. A message with too little supported wording gets an insufficient-text notice if neither rule fires.

- **Wording.** A calibrated TF-IDF logistic regression scores word unigrams, pairs and within-word character n-grams. A probability of at least 0.50 flags this row. The result shows the model’s starting probability. Larger positive or negative contributions get stronger shading. Contributions below 0.4 in absolute calibrated log-odds still affect the score and stay unmarked. Repeated features share their weight across occurrences, and word-pair features split their weight evenly across both words.
- **Links.** Hand-written local rules use a bundled public suffix list, inspect original numeric hosts, and check shorteners, mixed scripts, Punycode, unusual endings, subdomains, brand lookalikes and combinations of service words in a registered name. Addresses stay inert.
- **What it asks you to do.** Hand-written rules locate requests for money, named fees, private documents, codes or remote access. They also recognise outstanding charges with a supplied contact, verification links, threats, secrecy, impersonation and channel changes. The result quotes the matched wording and gives a reason and a practical next step. When all three checks are quiet, the app gives one general suggestion.

## Practise

Each untimed round draws five different messages from 35 fictional scams and 35 legitimate texts. Tap phrases inside the message bubble or use Tab and Space. Choose Scam or Fine to compare your selections with the annotated answer and see how the same three checks read the message. When all three checks miss a scam, the reveal says so and points out each annotated clue. Correct decisions raise the difficulty. The recap shows elapsed time, all five decisions and tips for the flags you missed. Start another mixed round or practise your weakest flag type.

## Three-signal results

The 70 drill scenarios and the review examples were used to develop the rules. Both held-out sets were reserved for evaluation. Historical positives include commercial spam and smishing.

| Set and actual label | Likely scam | Worth a second look | Looks ordinary |
|---|---:|---:|---:|
| Drill · scam | 2 | 30 | 3 |
| Drill · legitimate | 0 | 2 | 33 |
| Historical held-out · positive | 17 | 157 | 11 |
| Historical held-out · legitimate | 1 | 8 | 983 |
| Transactional held-out · positive (no examples) | 0 | 0 | 0 |
| Transactional held-out · legitimate | 0 | 4 | 96 |

The checker raised a concern on 32 of 35 drill scams. The three misses involved re-entering a delivery instruction, covering the cost of packaging and leaving an investment out of the group minutes. The app shows the corresponding practice notes on each reveal. All messages in these sets received a headline. [Missed-scam reveal](screenshots/missed-drill-mobile.png) · [Wording highlights](screenshots/wording-mobile.png)

## Wording model performance

The historical test split contains 1,177 messages, including 185 spam or smishing examples. The corpus, split seeds, calibration partition and 0.50 decision threshold are the same across the comparison. Values are truncated to six decimal places.

| Model | Precision | Recall | F1 | ROC-AUC | Brier | ECE | TN / FP / FN / TP |
|---|---:|---:|---:|---:|---:|---:|---|
| Previous | 0.966480 | 0.935135 | 0.950549 | 0.994867 | 0.011168 | 0.006566 | 986 / 6 / 12 / 173 |
| Revised | 0.961325 | 0.940540 | 0.950819 | 0.995259 | 0.011706 | 0.004810 | 985 / 7 / 11 / 174 |

The revision added 300 individually authored synthetic service messages to fitting. On 100 separately authored, held-out legitimate notices, the previous model flagged **24/100** and the revision flagged **2/100**. On the historical test it caught one more positive and raised one more false alarm. Precision and Brier score worsened. The exported weights occupy 321,109 bytes gzipped. The in-app model card reads these measurements from the bundled JSON. [Full report, comparison models and robustness results](ml/REPORT.md) · [Full-precision metrics](app/data/metrics.json)

These measurements apply to the wording model. The combined headline has no calibrated probability or measured field accuracy. Historical SMS includes commercial spam. Performance on recent campaigns, real transactional traffic, short email, chat and languages other than English remains unmeasured. The authored sets cover a limited range of senders and styles. A plausible message can pass all three checks, and a link warning cannot establish who controls a site. Verify unexpected requests through a known number or app.

## Privacy and verification

The production build bundles the model, public suffix list, icons and fonts. Wait for **Ready to use offline**, clear DevTools → Network, then check a message or play a drill. You can turn off networking and reload. Messages stay in tab memory. Only the theme preference goes into local storage. Serve the contents of `dist/` at a relative path on localhost or an HTTPS static host.

With Node.js 22+, npm, uv and local Chrome, run in the project directory:

```sh
npm ci
npm run build
npm test
(cd ml && uv run pytest)
npm run test:browser
```

The browser harness serves the build under `/second-glance/` using Python’s static server. It checks real clipboard paste, all six examples, drill completion and targeted practice, keyboard phrase toggles, axe accessibility checks, metric-table parity, zero post-load requests, page errors and offline reload at 390×844 and 1440×900. A locally managed Chromium and sub-path server can be selected with `CDP_URL` and `BASE_URL`. The JS parity test compares 288 messages with Python to a tolerance of 1e-6.

Both viewport runs passed on the shipped build with zero post-load requests and zero console errors. All 32 JS tests and 12 Python tests passed. The largest absolute difference across the 288 parity fixtures was 6.661338147750939 × 10⁻¹⁶.

To reproduce the combined counts with the shipped weights and regenerate the report and bundled model card:

```sh
(cd ml && uv run python evaluate_headlines.py)
npm run build
```

To reproduce the fitted models, evaluation and parity fixture:

```sh
(cd ml && uv run python train.py)
npm run build
npm test
```

## Data and licences

- Almeida and Gómez Hidalgo, *SMS Spam Collection* (2011), 5,574 source rows. [UCI](https://archive.ics.uci.edu/dataset/228/sms%2Bspam%2Bcollection) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- Mishra and Soni, *SMS Phishing Dataset for Machine Learning and Pattern Recognition* (2022), 5,971 source rows. [Mendeley Data v1](https://data.mendeley.com/datasets/f45bkkt8pr/1) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- The 400 authored synthetic transactional messages, 70 fictional practice scenarios and original code use the project MIT licence. [Source counts, deduplication and credits](ml/DATA.md) · [MIT licence](LICENSE) · [Bundled third-party notices](dist/NOTICES.txt)

## Built with

Student author: [arasakaxx](https://github.com/arasakaxx).

**AI disclosure.** The code in this repository was written by AI coding agents: OpenAI Codex implemented it, and Claude Code screened the problem, wrote the specification, reviewed each build in a real browser and sent back fixes over three rounds (the reviews are the reason the app has three signals instead of one). The author started the project, decided where it is published and entered, tested the app and is responsible for this submission. The model itself is a classic one trained from scratch on the datasets credited above; no large language model runs inside the app.

Python, uv, scikit-learn, vanilla JavaScript, esbuild, tldts, Punycode.js, Lucide, Bricolage Grotesque and Atkinson Hyperlegible Next. Browser acceptance uses Playwright and axe-core.
