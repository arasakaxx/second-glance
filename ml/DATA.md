# Training data and licences

Both licence records were checked on 2026-12-01 before training.

| Archive | Rows read | Original labels | Source and licence |
|---|---:|---|---|
| Tiago Almeida and José María Gómez Hidalgo, *SMS Spam Collection* (2011) | 5,574 | 4,827 ham, 747 spam | [UCI record and licence](https://archive.ics.uci.edu/dataset/228/sms%2Bspam%2Bcollection) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Sandhya Mishra and Devpriya Soni, *SMS Phishing Dataset for Machine Learning and Pattern Recognition*, version 1 (2022) | 5,971 | 4,844 ham, 489 spam, 638 smishing | [Mendeley record](https://data.mendeley.com/datasets/f45bkkt8pr/1) · [Publisher metadata, including data_licence](https://data.mendeley.com/public-api/datasets/f45bkkt8pr) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

## Reproduction and changes

Run `uv run python train.py` from this directory. The loader downloads the two publisher archives into ignored `.data/` and verifies SHA-256 before parsing. It reads only the label and message body. UCI and the later collection overlap substantially. Row counts above are source counts, before reconciliation.

| Archive member | SHA-256 of downloaded ZIP |
|---|---|
| SMSSpamCollection | 1587ea43e58e82b14ff1f5425c88e17f8496bfcdb67a583dbff9eefaf9963ce3 |
| Dataset_5971.csv | 9bbf3188fdad81495d8e82825648b9b63b53fc86841a3d26c02629990b233cc3 |

We lowercased labels and combined spam and smishing into the positive class. We grouped normalized bodies across both sources, folded HTTP URLs and numbers for template comparison, and retained one representative per consistent group. One empty or conflicting group was excluded. The 11,545 source rows yielded 5,885 examples, including 924 positives. The grouped representatives were split before learning the vocabulary, IDFs, coefficients or calibration parameters. See [the measurements](REPORT.md).

The production site contains learned feature weights and aggregate metrics. The drill has 70 original, fictional scenarios written individually for this app. Its annotations provide practice feedback. The parity fixture contains original test strings scored by the Python classifier.

## Authored synthetic service messages

The 300 lines in [fit.txt](transactional/fit.txt) and 100 lines in [holdout.txt](transactional/holdout.txt) were written individually for this project and released under the project MIT licence. Section headers identify fictional senders and are excluded from model input. Each set covers appointments, account access, delivery, statements, orders, repairs, bookings and other service notices. The sets have distinct sender rosters and use independently written message bodies. No personal messages were collected for this addition.

Only the 300 fit messages extend the original fitting partition. The original calibration and test partitions keep their original seeds and membership. The 100 evaluation messages were reserved before fitting. They measure false alarms on this authored sample only. Training checks for overlapping normalized template keys across the two authored sets and the historical corpus.

## Language coverage

Training and evaluation target English SMS. We did not identify a suitable licensed, labelled Traditional Chinese SMS collection with both ordinary and scam examples in this review. The app does not claim Traditional Chinese accuracy. The English model can also miss scams in mixed-language, transliterated or heavily disguised messages.
