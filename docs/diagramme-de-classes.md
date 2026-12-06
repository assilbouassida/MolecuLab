# MolecuLab : diagramme de classes

Modèle du domaine, conforme aux modèles Eloquent et aux migrations de `backend/`.
Les dates techniques `created_at` / `updated_at` sont omises.

```mermaid
classDiagram
  direction LR

  class User {
    +bigint id
    +string name
    +string email
    -string password
    +roleIn(laboratoryId) LabRole
  }
  class Laboratory {
    +bigint id
    +string name
    +text description
  }
  class Invitation {
    +bigint id
    +string email
    +LabRole role
    +datetime expires_at
    +datetime accepted_at
  }
  class Membership {
    +bigint id
    +LabRole role
  }
  class LabRole {
    <<enumeration>>
    owner
    admin
    researcher
    viewer
    +atLeast(role) bool
    +canManage(role) bool
  }
  class Project {
    +bigint id
    +string name
    +text description
    +string status
  }
  class Molecule {
    +bigint id
    +string name
    +text notes
    +string input_format
    +text input_structure
    +text canonical_smiles
    +string structure_hash
    +text inchi
    +string inchikey
    +text molblock_2d
    +text svg
    +int formal_charge
    +int aromatic_atom_count
    +json stereochemistry
    +json warnings
    +string molecular_formula
    +double molecular_weight
    +double exact_molecular_weight
    +double logp
    +double tpsa
    +int h_bond_donors
    +int h_bond_acceptors
    +int rotatable_bonds
    +int heavy_atom_count
    +int ring_count
    +double fraction_csp3
    +string rdkit_version
    +json conformer
    +structureHash(smiles)$ string
    +descriptorValues() array
  }
  class MoleculeRevision {
    +bigint id
    +text canonical_smiles
    +json descriptors
    +string rdkit_version
  }
  class Measurement {
    +bigint id
    +string property
    +double value
    +string unit
    +string method
    +string conditions
    +string reference
    +date measured_on
  }
  class Report {
    +bigint id
    +string title
    +text objective
    +text conclusions
    +json snapshot
  }
  class ActivityLog {
    +bigint id
    +string action
    +string subject_type
    +bigint subject_id
    +string description
    +record(laboratory, action, subject, description)$
  }

  User "1" -- "0..*" Membership : possède
  Laboratory "1" *-- "1..*" Membership : membres
  Membership --> LabRole : rôle

  Laboratory "1" *-- "0..*" Project
  Laboratory "1" *-- "0..*" Molecule
  Laboratory "1" *-- "0..*" Report
  Laboratory "1" *-- "0..*" ActivityLog
  Laboratory "1" *-- "0..*" Invitation : invite
  User "1" -- "0..*" Invitation : envoie
  Invitation --> LabRole : rôle

  Project "0..*" o-- "0..*" Molecule : regroupe
  Project "0..1" <-- "0..*" Report : concerne
  Molecule "1" *-- "1..*" MoleculeRevision : historique
  Molecule "1" *-- "0..*" Measurement : mesures

  User "0..1" <-- "0..*" Project : créé par
  User "0..1" <-- "0..*" Molecule : créée par
  User "0..1" <-- "0..*" MoleculeRevision : créée par
  User "0..1" <-- "0..*" Measurement : saisie par
  User "0..1" <-- "0..*" Report : rédigé par
  User "0..1" <-- "0..*" ActivityLog : auteur
```

## Notes

- `Membership` est la classe d'association entre `User` et `Laboratory` (table `laboratory_user`).
- `Project` et `Molecule` sont liés par la table `molecule_project`.
- Les descripteurs de `Molecule` sont **calculés** par RDKit ; `Measurement` contient les valeurs **expérimentales**.
- `Measurement` garde aussi `laboratory_id`, utilisé pour le contrôle d'accès.
- `Report.snapshot` est une copie figée : il ne référence pas les molécules, il reste intact si elles sont supprimées.
- `created_by` devient vide si le compte de l'utilisateur est supprimé (d'où `0..1`).
