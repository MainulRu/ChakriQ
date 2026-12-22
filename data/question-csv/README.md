# Question CSV exports

This folder stores structured question-draft CSV files generated from PDFs in `data/source-papers/`.

The directory structure mirrors the source exam folders:

```text
data/
├── source-papers/
│   ├── 46th-bcs-2024/
│   └── 47th-bcs/
└── question-csv/
    ├── 46th-bcs-2024/
    │   └── <pdf-name>-questions-draft.csv
    └── 47th-bcs/
        └── <pdf-name>-questions-draft.csv
```

CSV files use UTF-8 with BOM for reliable Bengali display in Excel. Every extracted row is marked `needs_human_review`; verify the question, options and answer before importing it into the live Question Bank.
