# BTC-ClusterLab — Bitcoin Transaction Traffic k-Means Assignment Workbench

Interactive web application organized directly around the three project objectives:

1. **Objective 1 — Feature Engineering (`02 · Obj 1: Feature Engineering`)**: Computes Transaction Frequency, Value Statistics, and Directed Graph Topology features (`js/features.js`), with interactive Raw vs. `log(1+x)` + Z-score histograms and sample per-transaction feature vectors.
2. **Objective 2 — k-Means Segmentation (`03 · Obj 2: k-Means Clustering`)**: Runs `k-means++` clustering strictly without labels (`js/math-ml.js`), auto-selects optimal `K` via Silhouette sweep (`K = 2..10`), displays plain-English behavioral cluster cards, 2D PCA map, and standardized centroid heatmaps.
3. **Objective 3 — Post-Hoc Case-Study Validation (`04 · Obj 3: Case-Study Validation`)**: Joins `licit`, `illicit`, and `unknown` labels strictly after clustering, offering one-click Guided Case Studies, `txId` search, Cluster × Class contingency tables, illicit enrichment ratios, ARI/NMI, temporal Fit vs. Holdout stability, and a 1-hop directed payment-flow subgraph inspector.

## Quick Start

1. Open `index.html` in any modern browser (Chrome, Edge, Firefox) — zero backend or install needed.
2. Use the **One-Click Assignment Presets** in Step 1 (`Standard Temporal Holdout`, `Full-Window Exploratory`, `Fast Demo Mode`), or click **Download Sample Elliptic CSVs** to test uploading aligned CSV files.
3. Click any of the 3 **Assignment Objective Cards** at the top of the page to jump directly to Objective 1, 2, or 3, or export your results as PDF/Print, CSV, or JSON in Step 5.
