# MolecuLab

Molecular design and management platform for research laboratories. Every value shown is calculated by RDKit, entered by a person as an experimental measurement, or, for aqueous solubility only, predicted by a locally trained machine learning model. The three are labelled differently. No external AI API is used.

| Folder | Stack |
|---|---|
| `frontend/` | React 18, TypeScript, Tailwind 4, React Query, Axios, Ketcher, 3Dmol.js, Recharts |
| `backend/` | Laravel 13, Sanctum (cookie sessions), policies, MySQL |
| `science-service/` | Python, FastAPI, RDKit, NumPy, scikit-learn |

Design, UML class diagram, database relationships and roles: [docs/architecture.md](docs/architecture.md).

## Requirements

PHP 8.3+, Composer, MySQL 8, Node 20.11+, Python 3.10+.

## First-time setup (Windows PowerShell, from this folder)

Science service:

```powershell
python -m venv science-service\.venv
science-service\.venv\Scripts\python -m pip install -r science-service\requirements.txt
```

Create `science-service\.env` from `.env.example` and set `SCIENCE_SERVICE_KEY` to a long random string.

Backend (create an empty MySQL database named `moleculab` first):

```powershell
cd backend; composer install; Copy-Item .env.example .env; php artisan key:generate
```

Set the same `SCIENCE_SERVICE_KEY` and your database credentials in `backend\.env`, then:

```powershell
php artisan migrate
```

Frontend:

```powershell
cd frontend; npm install --legacy-peer-deps
```

### Solubility model (optional)

The model is trained on your machine; without it the application works and the prediction card explains that no model is installed. Download the ESOL and AqSolDB datasets and run the notebook as described in [science-service/ml/README.md](science-service/ml/README.md). Restart the science service afterwards.

## Running

Three processes, each in its own terminal, from this folder:

```powershell
science-service\.venv\Scripts\python science-service\run.py
```

```powershell
php backend\artisan serve --port=8000
```

```powershell
npm --prefix frontend run dev
```

Open http://localhost:5173.

### Demo data (optional, local only)

With the science service running:

```powershell
php backend\artisan db:seed
```

This creates a laboratory of well-known compounds. The demo sign-in is defined in [backend/database/seeders/DatabaseSeeder.php](backend/database/seeders/DatabaseSeeder.php).

The seed also records published literature values (melting point and water solubility at 25 °C) with their reference: HSDB of the U.S. National Library of Medicine, read through PubChem, and DrugBank for (S)-ibuprofen. They are entered with the method « Valeur de la littérature »; the date on each one is the date of entry, not the date of an experiment. See [backend/database/seeders/LiteratureMeasurementsSeeder.php](backend/database/seeders/LiteratureMeasurementsSeeder.php) for every value and its source. Running the seed again adds nothing twice.

### Accounts, e-mail and invitations

- Profile (`/profil`): change the name, the e-mail address (current password required) and the password.
- « Mot de passe oublié ? » sends a reset link; the answer is the same whether or not the address has an account.
- A new account receives an e-mail-confirmation link (valid 60 minutes); a banner with a « Renvoyer le lien » button stays until the address is confirmed.
- Owners and admins can invite someone by e-mail (Laboratoire → Inviter par e-mail). The link is valid 7 days and only works for the invited address.
- **reCAPTCHA** (v2 checkbox) protects sign-up and sign-in. Create keys at https://www.google.com/recaptcha/admin (type v2 « Je ne suis pas un robot », add your domains, `localhost` for local work) and set `RECAPTCHA_SITE_KEY` and `RECAPTCHA_SECRET` in `backend/.env`. With both empty the check is off. The site key is served to the form by `GET /api/auth/captcha`; the secret never leaves the server, and the request is refused if Google cannot be reached. Google's public test keys (the box always passes, with a « for testing only » banner) are fine locally but protect nothing.
- Locally `MAIL_MAILER=log`, so no mail is sent: every message, with its link, is written to `backend/storage/logs/laravel.log`. For real delivery set the `MAIL_*` variables in `backend/.env` to an SMTP server. Links point to `FRONTEND_URL` (default `http://localhost:5173`); change it when deploying.

## Tests

```powershell
cd science-service; .venv\Scripts\python -m pytest -q
```

```powershell
php backend\artisan test
```

```powershell
npm --prefix frontend run typecheck; npm --prefix frontend test
```

Backend tests replace the science service with a stub; chemistry is tested in `science-service/tests`.

## Scientific notes

- **Descriptors**: molecular weight (average), exact mass (monoisotopic), Crippen LogP, TPSA, H-bond donors and acceptors, rotatable bonds, heavy atoms, SSSR ring count and fraction Csp3, all from RDKit. The RDKit version is stored with each molecule.
- **Identity**: two records are the same molecule when their canonical isomeric SMILES match. Tautomers and different salt forms are separate records. No standardisation or salt stripping is applied.
- **Stereochemistry**: stereoisomers, enhanced stereo groups (AND/OR) and unspecified centres or double bonds are preserved through drawing and storage.
- **3D models**: ETKDGv3, 10 conformers, MMFF94s with UFF fallback, lowest energy kept, fixed seed. It is not a global-minimum search, and force field energies are not comparable between different molecules.
- **Similarity**: Tanimoto on Morgan fingerprints (default radius 2, 2048 bits, chirality on).
- **Clustering** (Regroupement): K-Means (scikit-learn, 10 starts, fixed seed) on Morgan fingerprint bits, 2 to 12 groups, up to 2000 molecules. The silhouette index (-1 to 1) tells how distinct the groups are; the most central molecule of each group is flagged. K-Means gives groups of similar structures, not a chemical classification, and the number of groups is the user's choice.
- **Solubility prediction**: gradient boosting on 216 RDKit descriptors, the aromatic atom fraction and 1024 Morgan bits, trained on 8554 distinct molecules from ESOL (Delaney, 2004) and AqSolDB (Sorkun, Khetan and Er, *Scientific Data* 6:143, 2019). On molecules with a scaffold never seen in training the test RMSE is 1.21 LogS (about a factor of 16 on solubility; the Delaney equation gives 1.68 and the mean 2.34); on a random split it is 0.84. Predictions are computed on request and never stored; they are refused for inorganic and multi-component records, and flagged when the molecule belongs to the training data or resembles nothing in it. AqSolDB entries whose sources disagree (groups G2 and G4) were discarded. Curves and validity tests (predicted vs measured, error distribution, learning curve, target-randomisation test, error by similarity) are in [docs/rapport-modele-solubilite.md](docs/rapport-modele-solubilite.md); regenerate them with `science-service/ml/evaluate_solubility.py`. The figure is worse than a model trained on ESOL alone (0.97) because the larger set is more varied and its values are noisier; it is also a more honest estimate for new chemistry.
- **Archiving instead of deleting**: from the interface, « delete » never destroys data. Molecules, measurements, projects, reports and whole laboratories are archived (Laravel soft deletes), disappear from every list, count and export, and can be restored from the Archives page (laboratories: from « Vos laboratoires », owners only). Restoring follows the rule for deleting (author or admin). An archived structure cannot be registered again until it is restored; an archived measurement waits for its molecule.
- **Limits**: 500 heavy atoms per structure, 150 for 3D; query atoms and R-groups are rejected; similarity search covers up to 5000 molecules; comparison 10; report 20.

## Before deploying

- Serve the built frontend (`npm --prefix frontend run build`) and the API from the same site over HTTPS.
- Set `APP_ENV=production`, `APP_DEBUG=false`, `SESSION_SECURE_COOKIE=true`, `SANCTUM_STATEFUL_DOMAINS` to your host, and a MySQL user other than `root`.
- Keep the science service on a private network or loopback. Run it under a process manager.

## Not included yet

- Password reset, email verification and email invitations (members are added by the email of an existing account).
- Account deletion and profile editing.
- Server-side PDF generation (reports use the browser's print to PDF).
- Clustering (K-Means or hierarchical), which the scope marks as optional.
- Automated browser tests and React component tests.
- Predictions of anything other than aqueous solubility, and predictions in comparisons, reports or exports.
# MolecuLab
