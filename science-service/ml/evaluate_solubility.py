"""Évaluation complémentaire du modèle de solubilité : courbes et tests de validité.

Reprend exactement le nettoyage, les variables et les deux découpages du notebook
`train_solubility.ipynb` (mêmes graines), puis produit :
  1. LogS prédit contre LogS mesuré (deux découpages) ;
  2. la distribution des erreurs ;
  3. la comparaison avec les références (moyenne, équation d'ESOL) ;
  4. l'erreur selon la ressemblance avec les données d'entraînement ;
  5. la courbe d'apprentissage ;
  6. le test de randomisation des cibles (y-randomization), qui vérifie que le modèle
     apprend un vrai signal et non du bruit.

Usage (depuis science-service) :
    .venv\\Scripts\\python ml\\evaluate_solubility.py
Sorties : ../docs/figures/*.png et ../docs/evaluation-modele.json
"""

import json
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / "docs"
FIGURES = OUT / "figures"
FIGURES.mkdir(parents=True, exist_ok=True)

# --- Réutilise le code du notebook (nettoyage, variables, découpages, modèles candidats) ------
notebook = json.loads((HERE / "train_solubility.ipynb").read_text(encoding="utf-8"))
code = [("".join(c["source"])) for c in notebook["cells"] if c["cell_type"] == "code"]
setup, load, features, split, models = code[0], code[1], code[2], code[3], code[4]
models = models.split('train, _ = splits["squelette"]')[0]  # on ne relance pas la validation croisée
namespace: dict = {"__name__": "evaluation"}
import os  # noqa: E402

os.chdir(HERE)
for source in (setup, load, features, split, models):
    exec(compile(source, "<notebook>", "exec"), namespace)  # noqa: S102 - notre propre notebook

y, X, bits, keys = namespace["y"], namespace["X"], namespace["bits"], namespace["keys"]
splits, candidates, SEED = namespace["splits"], namespace["candidates"], namespace["SEED"]
nearest_similarity = namespace["nearest_similarity"]
from sklearn.ensemble import HistGradientBoostingRegressor  # noqa: E402
from sklearn.metrics import mean_absolute_error, r2_score, root_mean_squared_error  # noqa: E402

saved = json.loads((HERE.parent / "models" / "solubility_v1.json").read_text(encoding="utf-8"))
BLUE, ORANGE, GREY = "#2c52dd", "#e07b00", "#8a94a6"
plt.rcParams.update({"font.size": 11, "axes.spines.top": False, "axes.spines.right": False})

# --- Modèle retenu, réajusté sur le jeu d'entraînement de chaque découpage ----------------------
results, fitted = {}, {}
for name, (train, test) in splits.items():
    search = candidates()["gradient"].fit(X[train], y[train])
    fitted[name] = search.best_estimator_
    predicted = fitted[name].predict(X[test])
    results[name] = {
        "n_train": int(len(train)), "n_test": int(len(test)), "best_params": search.best_params_,
        "rmse": float(root_mean_squared_error(y[test], predicted)),
        "mae": float(mean_absolute_error(y[test], predicted)),
        "r2": float(r2_score(y[test], predicted)),
        "within_0_5": float(np.mean(np.abs(y[test] - predicted) <= 0.5)),
        "within_1": float(np.mean(np.abs(y[test] - predicted) <= 1.0)),
        "bias": float(np.mean(predicted - y[test])),
    }
    print(name, {k: (round(v, 3) if isinstance(v, float) else v) for k, v in results[name].items()}, flush=True)

# 1. Prédit contre mesuré
fig, axes = plt.subplots(1, 2, figsize=(11, 5), sharex=True, sharey=True)
for axis, (name, title) in zip(axes, [("aleatoire", "Découpage aléatoire"), ("squelette", "Squelettes jamais vus")]):
    _, test = splits[name]
    predicted = fitted[name].predict(X[test])
    lim = [min(y.min(), predicted.min()) - 0.3, max(y.max(), predicted.max()) + 0.3]
    axis.fill_between(lim, [lim[0] - 1, lim[1] - 1], [lim[0] + 1, lim[1] + 1], color=BLUE, alpha=0.08, label="± 1 unité LogS")
    axis.plot(lim, lim, color="black", linewidth=1)
    axis.scatter(y[test], predicted, s=7, alpha=0.35, color=BLUE)
    axis.set(title=f"{title}\nRMSE {results[name]['rmse']:.2f} · R² {results[name]['r2']:.2f} · n = {len(test)}", xlabel="LogS mesuré", xlim=lim, ylim=lim)
axes[0].set_ylabel("LogS prédit")
axes[0].legend(loc="upper left", frameon=False)
fig.tight_layout()
fig.savefig(FIGURES / "1-predit-contre-mesure.png", dpi=150)
plt.close(fig)

# 2. Distribution des erreurs (squelettes jamais vus)
_, test = splits["squelette"]
residuals = fitted["squelette"].predict(X[test]) - y[test]
fig, axis = plt.subplots(figsize=(7, 4.5))
axis.hist(residuals, bins=50, color=BLUE, alpha=0.85)
axis.axvline(0, color="black", linewidth=1)
axis.set(title=f"Erreurs de prédiction (squelettes jamais vus)\nbiais {residuals.mean():+.2f} · écart-type {residuals.std():.2f}",
         xlabel="LogS prédit − LogS mesuré", ylabel="Nombre de molécules")
fig.tight_layout()
fig.savefig(FIGURES / "2-distribution-erreurs.png", dpi=150)
plt.close(fig)

# 3. Comparaison avec les références
labels = ["Moyenne", "Équation\nd'ESOL", "Ridge", "Forêt\naléatoire", "Gradient\nboosting"]
keys_cv = ["moyenne", "equation_esol", "ridge", "foret", "gradient"]
cv = [saved["cross_validation_rmse"][k] for k in keys_cv]
base = saved["baselines_rmse"]["squelette"]
test_rmse = [base["moyenne"], base["equation_esol"], np.nan, np.nan, results["squelette"]["rmse"]]
x = np.arange(len(labels))
fig, axis = plt.subplots(figsize=(8.5, 4.8))
axis.bar(x - 0.2, cv, 0.4, color=GREY, label="Validation croisée (5 plis)")
axis.bar(x + 0.2, test_rmse, 0.4, color=BLUE, label="Test, squelettes jamais vus")
for i, (a, b) in enumerate(zip(cv, test_rmse)):
    axis.text(i - 0.2, a + 0.03, f"{a:.2f}", ha="center", fontsize=9)
    if not np.isnan(b):
        axis.text(i + 0.2, b + 0.03, f"{b:.2f}", ha="center", fontsize=9)
axis.set(xticks=x, xticklabels=labels, ylabel="RMSE (unités LogS, plus bas = mieux)", title="Le modèle retenu bat les méthodes de référence")
axis.legend(frameon=False)
fig.tight_layout()
fig.savefig(FIGURES / "3-comparaison-modeles.png", dpi=150)
plt.close(fig)

# 4. Erreur selon la ressemblance avec l'entraînement
train, test = splits["squelette"]
similarity = np.array([nearest_similarity(bits[i], bits[train]) for i in test])
predicted = fitted["squelette"].predict(X[test])
domain = []
for low, high in [(0.0, 0.3), (0.3, 0.5), (0.5, 0.7), (0.7, 1.01)]:
    mask = (similarity >= low) & (similarity < high)
    domain.append({"from": low, "to": min(high, 1.0), "n": int(mask.sum()), "rmse": float(root_mean_squared_error(y[test][mask], predicted[mask]))})
fig, axis = plt.subplots(figsize=(7, 4.5))
names = [f"{d['from']:.1f}–{d['to']:.1f}\n(n = {d['n']})" for d in domain]
axis.bar(names, [d["rmse"] for d in domain], color=BLUE)
for i, d in enumerate(domain):
    axis.text(i, d["rmse"] + 0.02, f"{d['rmse']:.2f}", ha="center", fontsize=9)
axis.set(xlabel="Similarité de Tanimoto avec la molécule la plus proche de l'entraînement", ylabel="RMSE", title="L'erreur baisse quand la molécule ressemble aux données connues")
fig.tight_layout()
fig.savefig(FIGURES / "4-erreur-selon-similarite.png", dpi=150)
plt.close(fig)

# 5. Courbe d'apprentissage (sur le découpage par squelettes)
params = results["squelette"]["best_params"]
rng = np.random.default_rng(SEED)
order = rng.permutation(train)
sizes = [0.1, 0.25, 0.5, 0.75, 1.0]
curve = []
for fraction in sizes:
    subset = order[: int(len(order) * fraction)]
    model = HistGradientBoostingRegressor(max_iter=400, early_stopping=True, random_state=SEED, **params).fit(X[subset], y[subset])
    curve.append({
        "n": int(len(subset)),
        "train_rmse": float(root_mean_squared_error(y[subset], model.predict(X[subset]))),
        "test_rmse": float(root_mean_squared_error(y[test], model.predict(X[test]))),
    })
    print("apprentissage", curve[-1], flush=True)
fig, axis = plt.subplots(figsize=(7, 4.5))
axis.plot([c["n"] for c in curve], [c["train_rmse"] for c in curve], "o-", color=GREY, label="Erreur sur l'entraînement")
axis.plot([c["n"] for c in curve], [c["test_rmse"] for c in curve], "o-", color=BLUE, label="Erreur sur les squelettes jamais vus")
axis.set(xlabel="Nombre de molécules d'entraînement", ylabel="RMSE", title="Courbe d'apprentissage : l'erreur de test se stabilise")
axis.legend(frameon=False)
fig.tight_layout()
fig.savefig(FIGURES / "5-courbe-apprentissage.png", dpi=150)
plt.close(fig)

# 6. Test de randomisation des cibles
shuffled = []
for repeat in range(3):
    permuted = np.random.default_rng(SEED + repeat).permutation(y[train])
    model = HistGradientBoostingRegressor(max_iter=400, early_stopping=True, random_state=SEED, **params).fit(X[train], permuted)
    shuffled.append({"rmse": float(root_mean_squared_error(y[test], model.predict(X[test]))), "r2": float(r2_score(y[test], model.predict(X[test])))})
    print("randomisation", shuffled[-1], flush=True)
fig, axis = plt.subplots(figsize=(6.5, 4.5))
axis.bar(["Vraies cibles", "Cibles mélangées\n(moyenne de 3 essais)"], [results["squelette"]["r2"], float(np.mean([s["r2"] for s in shuffled]))], color=[BLUE, ORANGE])
axis.axhline(0, color="black", linewidth=1)
axis.set(ylabel="R² sur les squelettes jamais vus", title="Test de randomisation : le signal appris est réel")
fig.tight_layout()
fig.savefig(FIGURES / "6-test-randomisation.png", dpi=150)
plt.close(fig)

(OUT / "evaluation-modele.json").write_text(json.dumps({
    "tests": results, "domaine": domain, "courbe_apprentissage": curve, "randomisation": shuffled,
    "reference": {"cv_rmse": saved["cross_validation_rmse"], "baselines": saved["baselines_rmse"]},
}, indent=2, ensure_ascii=False), encoding="utf-8")
print("terminé")
