# Modèle de solubilité (module bonus)

## Données

Deux jeux publics, à placer dans `ml/data/` :

1. **ESOL** (J. S. Delaney, *J. Chem. Inf. Comput. Sci.*, 2004, 44, 1000), version DeepChem : <https://deepchemdata.s3-us-west-1.amazonaws.com/datasets/delaney-processed.csv> (environ 97 Ko) → `ml/data/delaney-processed.csv`.
2. **AqSolDB** (B. Sorkun, A. Khetan, S. Er, *Scientific Data*, 2019, 6, 143), licence CC0 : <https://doi.org/10.7910/DVN/OVHAW8>, fichier `curated-solubility-dataset.tab` (3 844 092 octets) → `ml/data/curated-solubility-dataset.tab`. Le fichier « ingested » de Dataverse n'a pas la même somme MD5 que l'original ; l'empreinte SHA-256 du fichier utilisé est enregistrée dans `models/solubility_v1.json`.

Le notebook retire : les structures à plusieurs composants (sels, mélanges), les molécules sans carbone, les structures refusées par RDKit et les entrées AqSolDB dont les sources se contredisent (groupes G2 et G4). Les doublons sont fusionnés par SMILES canonique (médiane).

## Entraînement

Depuis le dossier `science-service` :

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-notebook.txt
```

```powershell
.\.venv\Scripts\python.exe -m notebook ml\train_solubility.ipynb
```

Le notebook écrit `models/solubility_v1.joblib` et `models/solubility_v1.json`.

Les variables du modèle sont calculées par `app/features.py`, partagé avec le service.
