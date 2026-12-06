# MolecuLab architecture

## Components

```mermaid
flowchart LR
  B[Browser: React + Ketcher + 3Dmol.js] -->|REST, session cookie + CSRF| L[Laravel 13 API]
  L --> DB[(MySQL)]
  L -->|HTTP + service key, internal only| S[Science service: FastAPI + RDKit + scikit-learn]
  N[Training notebook] -->|model file + checksum| S
```

| Component | Responsibility | Never does |
|---|---|---|
| `frontend/` | UI, structure drawing, 2D/3D display, charts | Compute chemical properties |
| `backend/` | Authentication, authorisation, persistence, reports, audit trail | Interpret chemistry |
| `science-service/` | Parsing, sanitisation, descriptors, coordinates, fingerprints, similarity, solubility prediction | Store data or know about users |

Descriptors are only ever written by the backend from a science service response. The API does not accept them from clients.

## UML class diagram

```mermaid
classDiagram
  class User {
    +id
    +name
    +email
    -password
  }
  class Laboratory {
    +id
    +name
    +description
  }
  class Membership {
    +id
    +role : owner|admin|researcher|viewer
  }
  class Project {
    +id
    +name
    +description
    +status : planning|active|on_hold|completed|archived
  }
  class Molecule {
    +id
    +name
    +notes
    +input_structure
    +canonical_smiles
    +inchi
    +inchikey
    +molblock_2d
    +svg
    +formal_charge
    +stereochemistry
    +descriptors (calculated)
    +warnings
    +rdkit_version
    +conformer
  }
  class MoleculeRevision {
    +id
    +canonical_smiles
    +descriptors
    +rdkit_version
    +created_at
  }
  class Measurement {
    +id
    +property
    +value
    +unit
    +method
    +conditions
    +reference
    +measured_on
  }
  class Report {
    +id
    +title
    +objective
    +conclusions
    +snapshot (immutable)
  }
  class ActivityLog {
    +id
    +action
    +subject_type
    +subject_id
    +description
  }

  User "1" --> "*" Membership
  Laboratory "1" *-- "*" Membership
  Laboratory "1" *-- "*" Project
  Laboratory "1" *-- "*" Molecule
  Laboratory "1" *-- "*" Report
  Laboratory "1" *-- "*" ActivityLog
  Project "*" o-- "*" Molecule
  Project "0..1" <-- "*" Report
  Molecule "1" *-- "*" MoleculeRevision
  Molecule "1" *-- "*" Measurement
  User "1" <-- "*" Molecule : created_by
  User "1" <-- "*" Measurement : recorded_by
  User "1" <-- "*" Report : created_by
```

## Database relationships

```mermaid
erDiagram
  users ||--o{ laboratory_user : has
  laboratories ||--o{ laboratory_user : has
  laboratories ||--o{ projects : owns
  laboratories ||--o{ molecules : owns
  laboratories ||--o{ reports : owns
  laboratories ||--o{ activity_logs : records
  laboratories ||--o{ invitations : invites
  users ||--o{ invitations : sends
  projects ||--o{ molecule_project : links
  molecules ||--o{ molecule_project : links
  molecules ||--o{ molecule_revisions : versions
  molecules ||--o{ measurements : measured
  projects |o--o{ reports : scopes
```

Constraints: `laboratory_user(laboratory_id, user_id)` is unique. `molecules(laboratory_id, structure_hash)` is unique, where the hash is SHA-256 of the canonical SMILES, so a stereoisomer is a different molecule and a rewritten SMILES of the same structure is a duplicate.

## Roles

| Ability | owner | admin | researcher | viewer |
|---|:-:|:-:|:-:|:-:|
| Read laboratory data, compare, export | ✓ | ✓ | ✓ | ✓ |
| Create and edit molecules, measurements, projects, reports | ✓ | ✓ | ✓ | |
| Delete records created by others | ✓ | ✓ | | |
| Manage researchers and viewers, edit laboratory | ✓ | ✓ | | |
| Manage owners and admins, delete laboratory | ✓ | | | |

A laboratory always keeps at least one owner.

## Isolation rules

1. Every laboratory resource lives under `/api/labs/{laboratory}/...`.
2. Non-members receive `404`, so laboratory identifiers cannot be probed.
3. Nested identifiers are resolved through the parent laboratory (scoped bindings), so `/labs/1/molecules/9` is `404` when molecule 9 belongs to another laboratory.
4. Identifiers sent in request bodies are validated against the current laboratory.
5. Role checks are Laravel policies.

## Solubility prediction

`science-service/ml/train_solubility.ipynb` trains the model and writes it to `science-service/models/` with a description file (data checksum, library versions, test errors). `app/features.py` is shared by the notebook and the service so both compute identical inputs. The service loads the model only if its checksum and versions match the description.

`POST /api/labs/{laboratory}/molecules/{molecule}/predictions/solubility` is open to every member, rate limited, and stores nothing: there is no prediction table, so a predicted value can never be read back as a property or a measurement.


## Accounts, e-mail and invitations

- `PATCH /api/auth/profile`, `PUT /api/auth/password`: change name, e-mail (current password required, resets confirmation) and password.
- `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`: Laravel's password broker; the reply never reveals whether an address has an account. A successful reset also confirms the address.
- `POST /api/auth/email/verification-notification` and `POST /api/auth/email/verify/{id}/{hash}`: the mailed link opens the web application, which calls the signed API route (relative signature, so it holds behind the dev proxy). Only the signed-in owner of the address can confirm it.
- `invitations` table: `laboratory_id`, `email`, `role`, `token_hash` (SHA-256; the token itself exists only in the mail), `invited_by`, `expires_at` (7 days), `accepted_at`. A new invitation replaces the pending one for the same address. `GET /api/invitations/{token}` is public and reveals only the laboratory, role and inviter; `POST /api/invitations/{token}/accept` requires the signed-in account to have the invited address.
- Inviting needs the same right as adding a member (admin or owner) and cannot grant a role above one's own.

## Archiving

`laboratories`, `molecules`, `projects`, `reports` and `measurements` carry a `deleted_at` column. Every `DELETE` route archives (Eloquent soft delete), so each default query already hides archived rows. `GET /api/labs/{laboratory}/archive` lists them and `POST /api/labs/{laboratory}/archive/{type}/{id}/restore` restores one, under the same policy as deleting. `GET /api/labs/archived` and `POST /api/labs/{id}/restore` serve archived laboratories to their owners. The `(laboratory_id, structure_hash)` uniqueness still holds for archived molecules, so registering the same structure again is refused with a message pointing to the Archives.

## Clustering

`POST /api/labs/{laboratory}/clustering` (any member, rate limited with the other science routes) sends the laboratory's canonical SMILES to the science service, which runs K-Means on Morgan fingerprints and returns labels, the most central molecule per group and the silhouette index. Nothing is stored.
