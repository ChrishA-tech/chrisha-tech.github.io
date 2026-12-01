# Hiring Ranking Audit

A retrospective ranking exercise using observed interview attendance from a public recruitment dataset. The outcome is whether a candidate attended a scheduled interview. The data does not record hire decisions, job performance or suitability. The ranking is an evaluation artifact for scheduling research and should not be used to screen applicants.

## Data and method

[The Interview Attendance Problem](https://www.kaggle.com/datasets/vishnusraghavan/the-interview-attendance-problem) contains historical interview records described as collected in the Indian recruitment industry. The workbook has 1,234 rows. The audit excludes 56 rows missing a usable date, label or candidate identifier. It trains on 963 earlier rows and tests on 215 later rows across seven dates. The cutoff is 1 July 2016.

Scores use interview format, venue clarity, whether the call letter was received and whether a follow-up call was acceptable. Blank or ambiguous responses become an explicit unknown category. The audit excludes candidate identifiers, gender, marital status, home and current location, and expected attendance from scoring. The workbook does not timestamp each logistics field, so a prospective test would need to confirm each field is available before scoring.

On each held-out interview date, select the top 30% of recorded candidates, rounding up. Treat tied scores at the cutoff as uniformly random and report their exact expected contribution. The daily batches are evaluation groupings. They do not establish that everyone in a batch competed for the same job.

## Holdout results

| Method | Precision at daily cutoff | Recall | ROC AUC | Brier score |
| --- | ---: | ---: | ---: | ---: |
| Uniform selection | 65.9% | 31.3% | 0.500 | 0.227 |
| Interview format only | 65.9% | 31.3% | 0.517 | 0.242 |
| Format and logistics | 72.8% | 34.6% | 0.624 | 0.215 |

The logistics model selected an expected 48.8 attendees out of 67 slots, versus 44.2 for uniform selection. The paired date-bootstrap interval for the precision gain was +1.8 to +15.8 percentage points. Only seven dates were available, so this is a descriptive uncertainty estimate with limited external validity. The model also led at the tested 15% and 50% capacities.

## Where it fails

- At the 30% cutoff, about 18 of 67 selected candidates were expected to miss their interview and about 92 of the 141 attendees were expected to fall below the cutoff. The second number reflects both ranking errors and the small selection budget.
- Walk-ins attended 64.9% of the time, while the model predicted 55.9% on average. For records with all three logistics answers unknown, observed attendance was 42.5% and mean predicted attendance was 36.7%. These are observed calibration gaps.
- On 4 December 2016, the model tied uniform selection on a batch of 86 interviews. On no holdout date did it underperform uniform selection at the chosen cutoff. Format-only also tied uniform selection on every date, illustrating the difference between pooled AUC and within-date usefulness.
- Missing logistics information may reflect recruiter contact quality, scheduling friction or how the fields were collected. Excluding sensitive inputs does not establish fairness. The records represent candidates already invited to interview, and the small, historical holdout does not establish generalisation to other employers or the UK.

For a real scheduling pilot, keep interview access unchanged and test support such as clearer venue instructions or reminders prospectively. Measure attendance effects directly.

## Reproduce

```sh
python -m pip install -r requirements.txt
python audit.py
python -m unittest test_audit.py
```

The script downloads the public ZIP if needed, or accepts a local copy with `--data /path/to/interview.zip`. It emits aggregate [results.json](results.json), including the source checksum and sensitivity by cutoff. Raw records and candidate-level rankings are excluded from this repository.
