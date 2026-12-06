# Rapport d'évaluation du modèle de solubilité (LogS)

Ce rapport décrit les données, la méthode et les tests du module de prédiction de la solubilité dans l'eau.
Tous les chiffres viennent de `science-service/ml/train_solubility.ipynb` (entraînement) et de
`science-service/ml/evaluate_solubility.py` (courbes et tests), qui reprennent les mêmes graines :
ils sont donc reproductibles. Les valeurs brutes sont dans `docs/evaluation-modele.json`.

## 1. Données

| Jeu | Référence | Licence |
|---|---|---|
| ESOL | J. S. Delaney, *J. Chem. Inf. Comput. Sci.* 44, 1000 (2004) | publique |
| AqSolDB | B. Sorkun, A. Khetan, S. Er, *Scientific Data* 6, 143 (2019), <https://doi.org/10.7910/DVN/OVHAW8> | CC0 |

Nettoyage : 11 110 lignes lues ; écartées 1 027 structures à plusieurs composants (sels, mélanges),
418 entrées d'AqSolDB dont les sources se contredisent (groupes G2 et G4), 71 molécules sans carbone et 2 structures refusées par RDKit.
Les doublons sont fusionnés par SMILES canonique (médiane). **8 554 molécules distinctes** restent, de LogS compris entre environ −13 et +2.

Variables (1 241) : 216 descripteurs 2D de RDKit, la fraction d'atomes aromatiques et 1 024 bits d'empreinte de Morgan.

## 2. Méthode et validation

Deux découpages 80 % / 20 % du même jeu :

- **aléatoire** : le test ressemble à l'entraînement (cas favorable) ;
- **par squelettes de Murcko** : le test ne contient que des squelettes jamais vus à l'entraînement. C'est le cas réel d'un chimiste qui dessine une nouvelle famille de molécules, et la mesure que l'application affiche.

Cinq modèles ont été comparés par validation croisée sur l'entraînement : moyenne, équation publiée d'ESOL, régression Ridge, forêt aléatoire, gradient boosting.
Le gradient boosting est retenu (RMSE 0,76 en validation croisée). Cette validation croisée mélange au hasard les molécules : elle est plus optimiste que le test par squelettes.

## 3. Résultats

![LogS prédit contre mesuré](figures/1-predit-contre-mesure.png)

| Test | RMSE | MAE | R² | Dans ± 0,5 | Dans ± 1 |
|---|---|---|---|---|---|
| Aléatoire (1 711 molécules) | 0,84 | 0,58 | 0,87 | 58 % | 83 % |
| Squelettes jamais vus (1 711) | **1,21** | 0,90 | 0,69 | 37 % | 66 % |

Une erreur de 1,21 unité LogS correspond à un facteur d'environ 16 sur la solubilité : le modèle donne un ordre de grandeur, pas une valeur précise.

![Comparaison avec les références](figures/3-comparaison-modeles.png)

Sur les squelettes jamais vus, le modèle (1,21) fait nettement mieux que la moyenne (2,34) et que l'équation d'ESOL (1,68).

![Distribution des erreurs](figures/2-distribution-erreurs.png)

Les erreurs sont centrées (biais +0,06) mais avec de longues queues : quelques molécules sont très mal prédites.

## 4. Tests de validité

**Test de randomisation des cibles.** Les valeurs de LogS de l'entraînement sont mélangées au hasard, puis le modèle est réentraîné (3 essais).
Il ne prédit alors rien d'utile (R² moyen d'environ −0,16, RMSE 2,33) : le signal appris avec les vraies valeurs n'est donc pas un artefact.

![Test de randomisation](figures/6-test-randomisation.png)

**Domaine d'applicabilité.** L'erreur selon la ressemblance (Tanimoto) avec la molécule la plus proche de l'entraînement :

![Erreur selon la similarité](figures/4-erreur-selon-similarite.png)

L'erreur ne descend nettement que pour les molécules très proches de données connues (similarité ≥ 0,7 : RMSE 0,97). En dessous, elle reste voisine de 1,2.
L'application signale une molécule déjà présente dans l'entraînement ou sans voisin proche (similarité < 0,3).

**Courbe d'apprentissage.**

![Courbe d'apprentissage](figures/5-courbe-apprentissage.png)

L'erreur de test passe de 1,34 (684 molécules) à 1,22 (6 843) puis se stabilise ; l'erreur d'entraînement reste à 0,5. Le modèle apprend bien ses données mais généralise moins bien :
ajouter des molécules du même type ne suffirait plus à gagner beaucoup.

## 5. Limites

- Les valeurs d'AqSolDB viennent de sources différentes (températures, méthodes) : le bruit des données limite à lui seul la précision possible.
- Le modèle n'a pas été entraîné sur des sels, mélanges, composés inorganiques ou organométalliques, et les refuse.
- Il ne tient pas compte du pH, de la température, de la forme cristalline : c'est une estimation de la solubilité intrinsèque dans l'eau.
- Une prédiction n'est pas une mesure : l'application ne l'enregistre jamais et la présente dans une couleur distincte.

## 6. Reproduire

```powershell
cd science-service
.venv\Scripts\python -m pip install -r requirements-notebook.txt
.venv\Scripts\python -m notebook ml\train_solubility.ipynb
.venv\Scripts\python ml\evaluate_solubility.py
```
