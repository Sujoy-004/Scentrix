# ML & evaluation

## What the model is

Serving uses **precomputed GraphSAGE embeddings** shipped in `backend/app/data/` — no model, no torch, and no vector database at request time (NumPy only).

- **Graph:** fragrances are linked when they share a primary accord and their note-Jaccard exceeds 0.2; top-k = 10 neighbors per node. The accord signal is scaled into the input features with weight 0.2.
- **Model:** 2-layer GraphSAGE, 64-d output, seed 42, edge_dropout 0.1, trained with an anchored InfoNCE contrastive loss (per-edge neighbor positives/negatives) plus a small off-diagonal Gram uniformity term against embedding collapse.
- **Text features:** `all-MiniLM-L6-v2` (384-d, L2-normalized) concatenated with graph features; the final artifact is `[4559×64]` float32, L2-normalized rows (`node_embeddings_jaccard.npy` + `node_ids_jaccard.json`).
- **Reproducibility record:** `backend/app/data/metadata.json` (training settings, validation gates, catalog SHA-256 `53ad1d50…af97f1`).

Regenerate with `python train.py` (needs `pip install -e ".[ml]"`; first run downloads MiniLM ~90 MB). Options: `--epochs` (default 100), `--text-model` (default `all-MiniLM-L6-v2`), `--skip-text`.

## How recommendations use it

A rating becomes a signed weight `(rating − 5)/5` clamped to [−1, 1]. The weighted average of rated items' embeddings is the user's preference vector (L2-normalized); cosine similarity (a dot product, since rows are normalized) ranks the catalog — a KNN search. Rated items are excluded. All-neutral ratings carry no signal and fall back to popularity. See [Architecture](architecture.md#the-3-state-warmth-machine).

## Evaluation — read this before quoting any number

There is **no real user-interaction history** in this repository (no user ratings, reviews, or observed behavior), so the headline evaluation is an **offline intrinsic proxy**, not user validation:

- Harness: `backend/ml/eval/run_cold_start_eval.py` (protocol: `backend/ml/eval/README-COLD-START.md`). For each k ∈ {1,2,3,5} seed items it runs 300 seeded trials (seed 42), drawing seeds from a random same-family group, and ranks with the user vector vs. popularity and random baselines. A candidate is "relevant" iff a content oracle (same primary accord AND note-Jaccard > 0.20) says it overlaps the seeds. Metrics: P@5, P@10, Recall@10, NDCG@10 with bootstrap 95% CIs.
- Retrained snapshot `f9117664b8` (in `backend/ml/eval/runs/`):

| k | P@5 | P@10 | Recall@10 | NDCG@10 | Win-rate vs popularity (R@10) |
|---|---|---|---|---|---|
| 1 | 0.3467 | 0.2383 | 0.6404 | 0.6597 | 0.9233 |
| 2 | 0.3553 | 0.2817 | 0.4058 | 0.4799 | 0.8167 |
| 3 | 0.4140 | 0.3377 | 0.3876 | 0.5193 | 0.9100 |
| 5 | 0.4860 | 0.3980 | 0.3217 | 0.5320 | 0.8133 |

- **Ablations** (`backend/ml/eval/ABLATIONS.md`): graph-only vs text-only vs full, plus a pure-content baseline. On the intrinsic oracle the pure-content profile beats every learned variant (win-rates 1–7%) because it ranks on the very features the oracle scores — so the table above proves retrieval capability, not user preference.
- **Real-behaviour check** (`backend/ml/eval/run_real_data_eval.py`, results in `backend/ml/eval/runs/real-data/`): on the public Atrafshan per-user vote dataset, popularity beats thin-feature content matching in ~90% of trials. The honest frontier is validating on a content-rich catalog with real votes.
- **Artifact validation** (`metadata.json`, all passing at export): exact `[4559×64]` shape, 4,559 unique ids in catalog order, L2 norms 1.0, no NaN/Inf, 0 rounded-duplicate rows, within-accord median cosine 0.3846 vs cross-accord −0.0204, 364 isolated nodes (7.98%). These gates validate the artifact's *structure*, not recommendation quality for real users.

**Bottom line:** quote the intrinsic numbers only with the label "offline intrinsic proxy (content oracle), not user-validated." Never present them as user satisfaction or match accuracy.
