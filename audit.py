"""Reproduce a retrospective interview-attendance ranking audit."""
import argparse
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder

URL = 'https://www.kaggle.com/api/v1/datasets/download/vishnusraghavan/the-interview-attendance-problem'
CUTOFF = pd.Timestamp('2016-07-01')
FLAGS = ['Venue_Clear', 'Call_Letter_Received', 'Follow-Up_Call_OK']
FIELDS = ['Date', 'Candidate_ID', 'Observed_Attendance', 'Interview_type', *FLAGS]


def load(path):
    with ZipFile(path) as archive, archive.open('Interview.xlsx') as sheet:
        data = pd.read_excel(sheet, usecols=FIELDS, engine='openpyxl')
    audit = {'raw_rows': len(data)}
    date = pd.to_datetime(data.Date, errors='coerce', format='mixed', dayfirst=True)
    labels = data.Observed_Attendance.astype('string').str.strip().str.lower().map({'yes': 1, 'no': 0})
    usable = date.notna() & labels.notna() & data.Candidate_ID.notna()
    audit['excluded_missing_date_or_label_or_id'] = int((~usable).sum())
    data = data.loc[usable].copy()
    if data.Candidate_ID.duplicated().any():
        raise ValueError('Duplicate candidate identifiers require a grouped temporal split')
    data['date'] = date.loc[usable].dt.normalize()
    data['attended'] = labels.loc[usable].astype(int)
    cleaned = data.Interview_type.astype('string').str.lower().str.replace(r'[^a-z]', '', regex=True)
    data['format'] = cleaned.map({'scheduled':'Scheduled','walkin':'Walk-in',
                                  'scheduledwalkin':'Scheduled walk-in','sceduledwalkin':'Scheduled walk-in'}).fillna('Unknown')
    for name in FLAGS:
        cleaned = data[name].astype('string').str.strip().str.lower()
        data[name] = np.select([cleaned.eq('yes').fillna(False).to_numpy(bool),
                                cleaned.str.startswith('no').fillna(False).to_numpy(bool)],
                               ['Yes','No'], default='Unknown')
    return data, audit


def fit(train, test, features):
    transform = ColumnTransformer([('categories', OneHotEncoder(handle_unknown='ignore'), features)])
    model = make_pipeline(transform, LogisticRegression(max_iter=1000))
    model.fit(train[features], train.attended)
    return model.predict_proba(test[features])[:, 1]


def equal_tie_selection(scores, capacity):
    """Return selection weights for uniform tie-breaking at the cutoff."""
    threshold = np.sort(scores)[-capacity]
    above = scores > threshold
    tied = scores == threshold
    return above.astype(float) + tied * ((capacity - above.sum()) / tied.sum())


def selected(frame, column, fraction):
    rows = []
    for date, part in frame.groupby('date', sort=True):
        size = max(1, int(np.ceil(len(part) * fraction)))
        weights = equal_tie_selection(part[column].to_numpy(), size)
        hits = float(weights @ part.attended.to_numpy())
        rows.append((date, len(part), size, int(part.attended.sum()), hits))
    return rows


def summarize(rows):
    _, n, slots, attendees, hits = zip(*rows)
    total = sum(hits)
    return {'rows':sum(n),'slots':sum(slots),'attendees_selected':total,
            'no_shows_selected':sum(slots)-total,'attendees_outside_cutoff':sum(attendees)-total,
            'precision':total/sum(slots),'recall':total/sum(attendees) if sum(attendees) else None}


def paired_interval(left, right):
    left, right = np.array(left, dtype=object), np.array(right, dtype=object)
    assert list(left[:,0]) == list(right[:,0])
    rng = np.random.default_rng(42)
    index = rng.integers(0,len(left),size=(2000,len(left)))
    delta = (left[:,-1]-right[:,-1]).astype(float)
    slots = left[:,2].astype(float)
    return list(np.quantile(delta[index].sum(axis=1)/slots[index].sum(axis=1), [.025,.975]))


def run(path):
    data, audit = load(path)
    train = data[data.date.lt(CUTOFF)]
    test = data[data.date.ge(CUTOFF)].copy()
    if min(train.attended.nunique(),test.attended.nunique()) != 2:
        raise ValueError('Both periods require attended and missed interviews')
    test['Uniform'] = 0.0
    test['Format only'] = fit(train,test,['format'])
    test['Format + logistics'] = fit(train,test,['format',*FLAGS])
    rankings = {name:selected(test,name,.30) for name in ('Uniform','Format only','Format + logistics')}
    metrics = {name:summarize(rows) for name,rows in rankings.items()}
    for name in metrics:
        m = metrics[name]
        pred = test[name] if name != 'Uniform' else np.full(len(test),train.attended.mean())
        m.update(auc=roc_auc_score(test.attended,pred),
                 average_precision=average_precision_score(test.attended,pred),
                 brier=brier_score_loss(test.attended,pred))
    full = rankings['Format + logistics']
    slices = {}
    for label, part in test.groupby('format'):
        slices[label] = {'rows':len(part),'observed':float(part.attended.mean()),
                         'predicted':float(part['Format + logistics'].mean())}
    all_unknown = test[FLAGS].eq('Unknown').all(axis=1)
    for label, part in test.groupby(all_unknown):
        slices['All logistics unknown' if label else 'Logistics partly observed'] = {
            'rows':len(part),'observed':float(part.attended.mean()),
            'predicted':float(part['Format + logistics'].mean())}
    shortfalls = [a for a,b in zip(full,rankings['Uniform']) if a[-1] < b[-1]-1e-9]
    worst = min(zip(full,rankings['Uniform']),key=lambda pair:pair[0][-1]-pair[1][-1])
    audit.update(sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
                 train_rows=len(train), test_rows=len(test), train_from=str(train.date.min().date()),
                 train_to=str(train.date.max().date()), test_from=str(test.date.min().date()),
                 test_to=str(test.date.max().date()), holdout_dates=int(test.date.nunique()))
    return {'audit':audit,'ranking':metrics,'slices':slices,
            'precision_delta_ci_vs_uniform':paired_interval(full,rankings['Uniform']),
            'precision_delta_ci_vs_format':paired_interval(full,rankings['Format only']),
            'dates_worse_than_uniform':len(shortfalls),
            'worst_batch':{'date':str(worst[0][0].date()),'rows':int(worst[0][1]),'slots':int(worst[0][2]),
                           'model_hits':worst[0][-1],'uniform_hits':worst[1][-1]},
            'capacity_sensitivity':{str(p):{name:summarize(selected(test,name,p))['precision'] for name in rankings}
                                    for p in [.15,.30,.50]}}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--data',type=Path,default=Path('interview-source.zip'))
    parser.add_argument('--output',type=Path,default=Path('results.json'))
    args=parser.parse_args()
    if not args.data.exists():
        with urlopen(URL,timeout=30) as response:
            args.data.write_bytes(response.read())
    args.output.write_text(json.dumps(run(args.data),indent=2,allow_nan=False)+'\n')


if __name__ == '__main__':
    main()
