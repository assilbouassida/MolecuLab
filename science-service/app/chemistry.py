"""RDKit operations. Every value returned here is computed by RDKit; nothing is estimated or simulated."""

from __future__ import annotations

import re

import numpy as np
from rdkit import Chem, DataStructs, rdBase
from rdkit.Chem import AllChem, Crippen, Descriptors, rdDepictor, rdFingerprintGenerator, rdMolDescriptors
from rdkit.Chem.Draw import rdMolDraw2D

MAX_HEAVY_ATOMS = 500
MAX_HEAVY_ATOMS_3D = 150


class StructureError(ValueError):
    """The submitted structure cannot be accepted. `problems` holds human readable reasons."""

    def __init__(self, message: str, problems: list[str] | None = None):
        super().__init__(message)
        self.message = message
        self.problems = problems or []


def _describe_problem(kind: str, message: str) -> str:
    """French wording for the common RDKit sanitization problems; anything else keeps RDKit's own text."""
    valence = re.search(r"Explicit valence for atom # (\d+) (\w+), (\d+), is greater than permitted", message)
    if valence:
        index, symbol, value = valence.groups()
        return f"Valence trop élevée pour l'atome n° {int(index) + 1} ({symbol}) : {value}."
    if kind == "KekulizeException":
        return "Impossible d'attribuer des liaisons simples et doubles au système aromatique (kékulisation)."
    if kind == "AtomKekulizeException":
        return "Un atome hors cycle est marqué comme aromatique."
    return f"Problème signalé par RDKit ({kind}) : {message}"


def _chemistry_problems(unsanitized: Chem.Mol) -> list[str]:
    problems = []
    for problem in Chem.DetectChemistryProblems(unsanitized):
        problems.append(_describe_problem(problem.GetType(), problem.Message()))
    return problems


def parse_structure(structure: str, fmt: str) -> Chem.Mol:
    """Parse and sanitize a SMILES string or MDL molblock, or raise StructureError."""
    if not structure or not structure.strip():
        raise StructureError("La structure est vide.")

    with rdBase.BlockLogs():
        if fmt == "smiles":
            text = structure.strip()
            mol = Chem.MolFromSmiles(text)
            if mol is None:
                raw = Chem.MolFromSmiles(text, sanitize=False)
                if raw is None:
                    raise StructureError("Syntaxe SMILES invalide.", ["RDKit ne peut pas lire cette chaîne SMILES."])
                raise StructureError("La structure est chimiquement invalide.", _chemistry_problems(raw))
        elif fmt == "molfile":
            mol = Chem.MolFromMolBlock(structure)
            if mol is None:
                raw = Chem.MolFromMolBlock(structure, sanitize=False)
                if raw is None:
                    raise StructureError("Fichier MOL invalide.", ["RDKit ne peut pas lire ce bloc MDL."])
                raise StructureError("La structure est chimiquement invalide.", _chemistry_problems(raw))
        else:
            raise StructureError(f"Format de structure non pris en charge : {fmt}")

    if mol.GetNumAtoms() == 0:
        raise StructureError("La structure ne contient aucun atome.")
    if any(atom.GetAtomicNum() == 0 or atom.HasQuery() for atom in mol.GetAtoms()) or any(
        bond.HasQuery() for bond in mol.GetBonds()
    ):
        raise StructureError(
            "Les atomes ou liaisons génériques et les groupes R ne sont pas pris en charge.",
            ["Les descripteurs ne sont définis que pour des molécules entièrement spécifiées."],
        )
    if mol.GetNumHeavyAtoms() > MAX_HEAVY_ATOMS:
        raise StructureError(f"La structure dépasse la limite de {MAX_HEAVY_ATOMS} atomes lourds.")
    return _drop_redundant_absolute_groups(mol)


def _drop_redundant_absolute_groups(mol: Chem.Mol) -> Chem.Mol:
    """Editors may label ordinary absolute centres as an ABS group. Alone it adds nothing to plain
    stereochemistry, and keeping it would give the same molecule two different canonical forms."""
    groups = mol.GetStereoGroups()
    if not groups or any(g.GetGroupType() != Chem.StereoGroupType.STEREO_ABSOLUTE for g in groups):
        return mol
    editable = Chem.RWMol(mol)
    editable.SetStereoGroups([])
    return editable.GetMol()


def to_molblock(mol: Chem.Mol, conf_id: int = -1) -> str:
    """Write a molfile that other programs read with the intended stereochemistry.

    In V2000 an unset chiral flag means "racemic or relative" to editors such as Ketcher, so structures
    without enhanced stereo groups must be flagged absolute."""
    output = Chem.Mol(mol)
    if output.GetStereoGroups():
        return Chem.MolToMolBlock(output, confId=conf_id, forceV3000=True)
    if any(atom.GetChiralTag() != Chem.ChiralType.CHI_UNSPECIFIED for atom in output.GetAtoms()):
        output.SetIntProp("_MolFileChiralFlag", 1)
    return Chem.MolToMolBlock(output, confId=conf_id)


def canonical_smiles(mol: Chem.Mol) -> str:
    """Canonical isomeric SMILES. Enhanced stereo groups (AND/OR/ABS) need CXSMILES or they are lost."""
    if mol.GetStereoGroups():
        copy = Chem.Mol(mol)
        copy.RemoveAllConformers()  # keep coordinates out of the CXSMILES extension
        return Chem.MolToCXSmiles(copy)
    return Chem.MolToSmiles(mol)


def descriptors(mol: Chem.Mol) -> dict:
    return {
        "molecular_formula": rdMolDescriptors.CalcMolFormula(mol),
        "molecular_weight": round(Descriptors.MolWt(mol), 4),
        "exact_molecular_weight": round(Descriptors.ExactMolWt(mol), 6),
        "logp": round(Crippen.MolLogP(mol), 4),
        "tpsa": round(rdMolDescriptors.CalcTPSA(mol), 2),
        "h_bond_donors": rdMolDescriptors.CalcNumHBD(mol),
        "h_bond_acceptors": rdMolDescriptors.CalcNumHBA(mol),
        "rotatable_bonds": rdMolDescriptors.CalcNumRotatableBonds(mol),
        "heavy_atom_count": mol.GetNumHeavyAtoms(),
        "ring_count": rdMolDescriptors.CalcNumRings(mol),
        "fraction_csp3": round(rdMolDescriptors.CalcFractionCSP3(mol), 4),
    }


def stereo_summary(mol: Chem.Mol) -> dict:
    elements = Chem.FindPotentialStereo(mol)
    atoms = [e for e in elements if e.type == Chem.StereoType.Atom_Tetrahedral]
    bonds = [e for e in elements if e.type == Chem.StereoType.Bond_Double]
    specified = Chem.StereoSpecified.Specified
    return {
        "stereocenters": len(atoms),
        "unspecified_stereocenters": sum(1 for e in atoms if e.specified != specified),
        "stereo_double_bonds": len(bonds),
        "unspecified_stereo_double_bonds": sum(1 for e in bonds if e.specified != specified),
        "enhanced_stereo_groups": len(mol.GetStereoGroups()),
    }


def structure_warnings(mol: Chem.Mol, stereo: dict) -> list[str]:
    warnings = []
    fragments = len(Chem.GetMolFrags(mol))
    if fragments > 1:
        warnings.append(
            f"L'enregistrement contient {fragments} composants non liés (par exemple un sel ou un solvate). "
            "Les descripteurs portent sur l'ensemble."
        )
    if any(atom.GetNumRadicalElectrons() for atom in mol.GetAtoms()):
        warnings.append("La structure contient des électrons radicalaires. Vérifiez que c'est voulu.")
    if stereo["unspecified_stereocenters"]:
        warnings.append(f"Stéréocentres potentiels non définis : {stereo['unspecified_stereocenters']}.")
    if stereo["unspecified_stereo_double_bonds"]:
        warnings.append(f"Doubles liaisons de géométrie non définie : {stereo['unspecified_stereo_double_bonds']}.")
    return warnings


def depiction(mol: Chem.Mol, width: int = 480, height: int = 360) -> tuple[str, str]:
    """Return (2D molblock, SVG drawing) with freshly generated coordinates."""
    flat = Chem.Mol(mol)
    rdDepictor.Compute2DCoords(flat)
    molblock = to_molblock(_mark_unknown_double_bonds(flat))
    drawer = rdMolDraw2D.MolDraw2DSVG(width, height)
    options = drawer.drawOptions()
    options.clearBackground = False
    options.addStereoAnnotation = True
    rdMolDraw2D.PrepareAndDrawMolecule(drawer, flat)
    drawer.FinishDrawing()
    return molblock, drawer.GetDrawingText()


def _mark_unknown_double_bonds(mol: Chem.Mol) -> Chem.Mol:
    """Flat coordinates always look like E or Z. Cross the bonds whose geometry was never specified,
    so that reading the drawing back does not invent it."""
    marked = Chem.Mol(mol)
    for element in Chem.FindPotentialStereo(marked):
        if element.type == Chem.StereoType.Bond_Double and element.specified != Chem.StereoSpecified.Specified:
            marked.GetBondWithIdx(element.centeredOn).SetStereo(Chem.BondStereo.STEREOANY)
    return marked


def analyze(structure: str, fmt: str) -> dict:
    mol = parse_structure(structure, fmt)
    stereo = stereo_summary(mol)
    molblock, svg = depiction(mol)
    with rdBase.BlockLogs():
        inchi = Chem.MolToInchi(mol) or None
    return {
        "canonical_smiles": canonical_smiles(mol),
        "inchi": inchi,
        "inchikey": Chem.InchiToInchiKey(inchi) if inchi else None,
        "molblock_2d": molblock,
        "svg": svg,
        "formal_charge": Chem.GetFormalCharge(mol),
        "aromatic_atom_count": sum(1 for atom in mol.GetAtoms() if atom.GetIsAromatic()),
        "stereochemistry": stereo,
        "descriptors": descriptors(mol),
        "warnings": structure_warnings(mol, stereo),
        "rdkit_version": rdBase.rdkitVersion,
    }


def conformer_3d(structure: str, fmt: str, num_conformers: int = 10, seed: int = 42) -> dict:
    """ETKDGv3 embedding followed by MMFF94s (or UFF) optimisation; returns the lowest energy conformer found."""
    mol = parse_structure(structure, fmt)
    if mol.GetNumHeavyAtoms() > MAX_HEAVY_ATOMS_3D:
        raise StructureError(f"La génération 3D est limitée à {MAX_HEAVY_ATOMS_3D} atomes lourds.")

    stereo = stereo_summary(mol)
    warnings = []
    if stereo["unspecified_stereocenters"] or stereo["unspecified_stereo_double_bonds"]:
        warnings.append("La stéréochimie non définie a été attribuée arbitrairement dans ce modèle 3D.")
    if len(Chem.GetMolFrags(mol)) > 1:
        warnings.append("La position relative des composants non liés n'a pas de sens physique.")
    if stereo["enhanced_stereo_groups"]:
        warnings.append("Le modèle montre un seul stéréoisomère des groupes de stéréochimie étendue.")

    with rdBase.BlockLogs():
        mol_h = Chem.AddHs(mol)
        params = AllChem.ETKDGv3()
        params.randomSeed = seed
        params.timeout = 30
        conformer_ids = list(AllChem.EmbedMultipleConfs(mol_h, numConfs=num_conformers, params=params))
        if not conformer_ids:
            params.useRandomCoords = True
            conformer_ids = list(AllChem.EmbedMultipleConfs(mol_h, numConfs=num_conformers, params=params))
        if not conformer_ids:
            raise StructureError("ETKDG n'a pas pu générer de conformation 3D pour cette structure.")

        force_field = None
        results = None
        if AllChem.MMFFHasAllMoleculeParams(mol_h):
            force_field = "MMFF94s"
            results = AllChem.MMFFOptimizeMoleculeConfs(mol_h, mmffVariant="MMFF94s", maxIters=2000)
        elif AllChem.UFFHasAllMoleculeParams(mol_h):
            force_field = "UFF"
            results = AllChem.UFFOptimizeMoleculeConfs(mol_h, maxIters=2000)

    energy = None
    converged = None
    best = conformer_ids[0]
    if results is not None:
        # Each result is (not_converged_flag, energy). Prefer converged conformers, then lowest energy.
        index = min(range(len(results)), key=lambda i: (results[i][0] != 0, results[i][1]))
        best = conformer_ids[index]
        converged = results[index][0] == 0
        energy = round(results[index][1], 4)
        if not converged:
            warnings.append("L'optimisation de géométrie n'a pas complètement convergé.")
    else:
        warnings.append("Aucun champ de force ne couvre cette molécule : la géométrie n'est pas optimisée.")

    return {
        "molblock_3d": to_molblock(mol_h, best),
        "method": "ETKDGv3",
        "force_field": force_field,
        "energy_kcal_mol": energy,
        "converged": converged,
        "conformers_generated": len(conformer_ids),
        "random_seed": seed,
        "warnings": warnings,
        "rdkit_version": rdBase.rdkitVersion,
    }


def _fingerprints(smiles_list: list[str], radius: int, n_bits: int, use_chirality: bool):
    generator = rdFingerprintGenerator.GetMorganGenerator(radius=radius, fpSize=n_bits, includeChirality=use_chirality)
    return [generator.GetFingerprint(parse_structure(smiles, "smiles")) for smiles in smiles_list]


def _parameters(radius: int, n_bits: int, use_chirality: bool) -> dict:
    return {
        "fingerprint": "Morgan",
        "radius": radius,
        "n_bits": n_bits,
        "use_chirality": use_chirality,
        "metric": "Tanimoto",
        "rdkit_version": rdBase.rdkitVersion,
    }


def similarity_matrix(smiles_list: list[str], radius: int = 2, n_bits: int = 2048, use_chirality: bool = True) -> dict:
    fps = _fingerprints(smiles_list, radius, n_bits, use_chirality)
    matrix = np.array([DataStructs.BulkTanimotoSimilarity(fp, fps) for fp in fps])
    return {
        "matrix": np.round(matrix, 4).tolist(),
        "on_bits": [fp.GetNumOnBits() for fp in fps],
        "parameters": _parameters(radius, n_bits, use_chirality),
    }


def similarity_search(
    query: str, query_format: str, library: list[str], radius: int = 2, n_bits: int = 2048, use_chirality: bool = True
) -> dict:
    query_smiles = canonical_smiles(parse_structure(query, query_format))
    fps = _fingerprints([query_smiles, *library], radius, n_bits, use_chirality)
    return {
        "query_smiles": query_smiles,
        "scores": [round(score, 4) for score in DataStructs.BulkTanimotoSimilarity(fps[0], fps[1:])],
        "parameters": _parameters(radius, n_bits, use_chirality),
    }


def cluster_kmeans(smiles_list: list[str], k: int, radius: int = 2, n_bits: int = 2048, use_chirality: bool = True) -> dict:
    """Group molecules with K-Means on their Morgan fingerprint bits.

    The result is reproducible (fixed seed). The silhouette score (-1 to 1) tells how well separated the groups are.
    """
    from sklearn.cluster import KMeans
    from sklearn.metrics import silhouette_score

    if not 2 <= k < len(smiles_list):
        raise StructureError("Le nombre de groupes doit être au moins 2 et inférieur au nombre de molécules.")
    fps = _fingerprints(smiles_list, radius, n_bits, use_chirality)
    bits = np.zeros((len(fps), n_bits), dtype=np.float32)
    for row, fp in enumerate(fps):
        DataStructs.ConvertToNumpyArray(fp, bits[row])
    model = KMeans(n_clusters=k, n_init=10, random_state=42).fit(bits)
    labels = model.labels_
    silhouette = float(silhouette_score(bits, labels)) if len(set(labels)) > 1 else None
    distances = np.linalg.norm(bits - model.cluster_centers_[labels], axis=1)
    representatives = {}
    for cluster in sorted(set(labels.tolist())):
        members = np.where(labels == cluster)[0]
        representatives[cluster] = int(members[np.argmin(distances[members])])
    return {
        "labels": labels.tolist(),
        "representatives": {str(c): i for c, i in representatives.items()},
        "silhouette": None if silhouette is None else round(silhouette, 3),
        "parameters": {**_parameters(radius, n_bits, use_chirality), "algorithm": "K-Means", "k": k, "seed": 42},
    }
