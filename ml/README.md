# Machine learning effort model

PlanCost shows a machine learning estimate next to COCOMO I and COCOMO II. This folder holds everything needed to rebuild it from the raw data.

| File | What it is |
|---|---|
| `data/cocomo81.csv` | The COCOMO81 dataset: 63 real projects (Boehm, 1981) from the PROMISE repository, used for training |
| `data/nasa93.arff` | The NASA93 dataset: 93 NASA projects from the PROMISE repository, used only as an external test |
| `train.py` | Loads the data, trains the models, evaluates them and writes the result |
| `train.ipynb` | The same steps one at a time, with charts, for reading and presenting |
| `requirements.txt` | Python packages for `train.py` (the notebook also needs Jupyter and Matplotlib) |

The trained model is written to `src/engine/ml/effortModel.json`. The app reads that file in `src/engine/ml/effortModel.ts`, so predictions run in the browser with no server and no AI service.

## Run it

```bash
pip install -r ml/requirements.txt
python ml/train.py
```

The script prints the learned weights and the accuracy of each method (leave-one-out on COCOMO81, then the external test on NASA93), and rewrites the JSON file. It takes about a second. The same data always gives the same model.

## The data

Every project in COCOMO81 has:

- `mode`: `org` (organic), `sd` (semi-detached) or `e` (embedded)
- 15 cost-driver ratings (`rely`, `data`, `cplx`, `time`, `stor`, `virt`, `turn`, `acap`, `aexp`, `pcap`, `vexp`, `lexp`, `modp`, `tool`, `sced`) from `vl` to `xh`; `train.py` turns each into Boehm's multiplier (for example RELY `h` = 1.15)
- `loc`: delivered size in KLOC
- `acteffort`: the effort the project really took, in person-months

These are the same inputs as COCOMO I Intermediate, so any PlanCost project can be fed to the model directly.

## Method

1. **Features.** COCOMO multiplies its inputs (E = a × KLOC^b × EM1 × ... × EM15). Taking logs turns this into a sum: ln E = ln a + b ln KLOC + Σ ln EMi. Each project becomes x = [ln KLOC, ln EM1, ..., ln EM15] plus four mode columns, and the target is y = ln(actual effort). The mode columns are 0/1 flags for semi-detached and embedded (they change ln a) and the same flags times ln KLOC (they change b); organic is the reference. This gives every mode its own a and b, as in COCOMO.
2. **Ridge regression.** Learns one weight per feature (20 in total): β = (X₁ᵀX₁ + λP)⁻¹ X₁ᵀy. The penalty λ keeps the weights stable with only 63 projects; the intercept is not penalised. λ is chosen from {0, 0.1, 0.3, 1, 3, 10, 30} by leave-one-out error. The prediction is PM = a_mode × KLOC^b_mode × Π EMi^βi, so a driver weight of 1 means the data agrees with Boehm's multiplier.
3. **Estimation by analogy (k = 3).** Standardise the 16 base features (size and drivers), find the 3 projects with the smallest Euclidean distance, and multiply their mean productivity (PM per KLOC) by the new project's KLOC. The app shows these projects to the user.
4. **Evaluation.** Nested leave-one-out cross-validation: train on 62 projects, predict the one left out, repeat 63 times, and choose λ inside each training set only. Measures: MRE = |actual − predicted| / actual, MMRE (mean), MdMRE (median) and PRED(25) (share of projects within 25%). The baseline is Intermediate COCOMO with Boehm's published constants.
5. **External test.** The final model, trained on all 63 COCOMO81 projects, predicts the 93 NASA93 projects, which neither the model nor Boehm's constants have seen. The same three measures are reported for the model, the analogy method and Boehm's equation.

## Limitations

- 63 projects from the 1970s: the learned weights describe that era.
- Small data limits accuracy whatever the model; the results are reported as they come out, including when COCOMO does as well.
- The baseline is not a fair contest in COCOMO's favour: Boehm calibrated his constants on these same 63 projects, while every ridge and analogy prediction comes from a model that never saw the project.
- The model needs the COCOMO I ratings and a size estimate, like COCOMO itself.

To retrain on other data (for example NASA93 or your own projects), save it as a CSV or ARFF file with the same columns (ratings as letters or as multipliers) and run `python ml/train.py --data path/to/file.csv`. Without a mode column the model uses only the 16 base features.

## References

- Boehm, B. W. (1981). *Software Engineering Economics*. Prentice Hall.
- Sayyad Shirabad, J. and Menzies, T. J. (2005). *The PROMISE Repository of Software Engineering Databases*. University of Ottawa.
- Hoerl, A. E. and Kennard, R. W. (1970). Ridge regression. *Technometrics* 12(1).
- Shepperd, M. and Schofield, C. (1997). Estimating software project effort using analogies. *IEEE TSE* 23(11).
