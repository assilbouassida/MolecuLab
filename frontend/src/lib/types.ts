export type Role = 'owner' | 'admin' | 'researcher' | 'viewer';

export interface User { id: number; name: string; email: string; email_verified?: boolean }

export interface Laboratory {
  id: number; name: string; description: string | null; role: Role;
  molecules_count: number; projects_count: number; members_count: number;
}

export interface Descriptors {
  molecular_formula: string; molecular_weight: number; exact_molecular_weight: number; logp: number; tpsa: number;
  h_bond_donors: number; h_bond_acceptors: number; rotatable_bonds: number; heavy_atom_count: number;
  ring_count: number; fraction_csp3: number;
}

export interface Stereo {
  stereocenters: number; unspecified_stereocenters: number; stereo_double_bonds: number;
  unspecified_stereo_double_bonds: number; enhanced_stereo_groups: number;
}

export interface Analysis {
  canonical_smiles: string; inchi: string | null; inchikey: string | null; molblock_2d: string; svg: string;
  formal_charge: number; aromatic_atom_count: number; stereochemistry: Stereo; descriptors: Descriptors;
  warnings: string[]; rdkit_version: string;
}

export interface Measurement {
  id?: number; property: string; value: number; unit: string; method: string; conditions: string | null;
  reference: string | null; measured_on: string; recorded_by: string | null; can_delete?: boolean;
}

export interface Molecule {
  id: number; name: string; notes: string | null; canonical_smiles: string; inchi: string | null;
  inchikey: string | null; svg: string; molblock_2d: string; formal_charge: number; aromatic_atom_count: number;
  stereochemistry: Stereo; warnings: string[]; descriptors: Descriptors;
  descriptor_source: { type: 'calculated'; software: string };
  conformer?: Conformer | null; created_by?: { id: number; name: string } | null;
  projects?: { id: number; name: string }[]; measurements?: Measurement[];
  revisions?: { id: number; canonical_smiles: string; rdkit_version: string; created_at: string; created_by: string | null }[];
  permissions?: { update: boolean; delete: boolean };
  created_at: string; updated_at: string;
}

export interface SolubilityPrediction {
  property: 'LogS'; value: number; unit: string; nearest_similarity: number; in_training_data: boolean; warnings: string[];
  model: { name: string; version: string; algorithm: string; trained_on: string; n_molecules: number; dataset: string; rmse_new_scaffolds: number; rmse_random_split: number };
}

export interface Conformer {
  molblock_3d: string; method: string; force_field: string | null; energy_kcal_mol: number | null;
  converged: boolean | null; conformers_generated: number; random_seed: number; warnings: string[]; rdkit_version: string;
}

export interface Paginated<T> { data: T[]; meta: { current_page: number; last_page: number; total: number } }

export type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed' | 'archived';

export interface Project {
  id: number; name: string; description: string | null; status: ProjectStatus; molecules_count: number;
  created_by: { id: number; name: string } | null; created_at: string;
  molecules?: Molecule[]; permissions?: { update: boolean; delete: boolean };
}

export interface Similarity {
  matrix: number[][]; on_bits: number[];
  parameters: { fingerprint: string; radius: number; n_bits: number; use_chirality: boolean; metric: string; rdkit_version: string };
}

export interface SearchResult {
  query_smiles: string; searched: number;
  hits: { similarity: number; molecule: { id: number; name: string; canonical_smiles: string; molecular_formula: string; svg: string } }[];
}

export interface ReportSummary {
  id: number; title: string; created_at: string; molecules_count: number;
  project: { id: number; name: string } | null; created_by: { id: number; name: string } | null;
}

export interface Report extends ReportSummary {
  objective: string | null; conclusions: string | null; permissions: { delete: boolean };
  snapshot: {
    generated_at: string; laboratory: string; project: string | null; author: string; similarity: Similarity | null;
    molecules: (Pick<Molecule, 'id' | 'name' | 'canonical_smiles' | 'inchikey' | 'svg' | 'formal_charge' | 'stereochemistry' | 'warnings' | 'descriptors'> & {
      rdkit_version: string; measurements: Measurement[];
    })[];
  };
}

export interface Member { id: number; role: Role; user: User }

export interface Dashboard {
  counts: Record<'molecules' | 'projects' | 'active_projects' | 'measurements' | 'reports' | 'members' | 'without_measurements' | 'without_project', number>;
  latest_molecules: { id: number; name: string; molecular_formula: string; molecular_weight: number; svg: string }[];
  molecular_weight_distribution: { range: string; count: number }[];
  property_space: { id: number; name: string; molecular_weight: number; logp: number }[];
  recent_activity: { id: number; user: string | null; description: string; created_at: string }[];
}

export interface Invitation { id: number; email: string; role: Role; expires_at: string; invited_by: string | null }
