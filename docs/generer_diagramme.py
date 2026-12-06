"""Génère diagramme-de-classes.svg (notation UML). Usage : python docs/generer_diagramme.py"""

from html import escape
from pathlib import Path

WIDTH, HEIGHT = 2180, 1560
BLUE, FILL, LINE_H = "#174a82", "#d6e8fa", 26
out: list[str] = []


def text(x, y, value, size=18, anchor="start", color="#1a1a1a", bold=False, italic=False):
    style = (' font-weight="bold"' if bold else "") + (' font-style="italic"' if italic else "")
    out.append(f'<text x="{x}" y="{y}" font-size="{size}" text-anchor="{anchor}" fill="{color}"{style}>{escape(value)}</text>')


def box(x, y, w, name, attributes, methods=(), enum=False):
    head = 66 if enum else 44
    attr_h = len(attributes) * LINE_H + 16
    meth_h = len(methods) * LINE_H + 16 if methods else 0
    height = head + attr_h + meth_h
    out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{height}" fill="white" stroke="{BLUE}" stroke-width="2"/>')
    out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{head}" fill="{FILL}" stroke="{BLUE}" stroke-width="2"/>')
    if enum:
        text(x + w / 2, y + 25, "«enumeration»", 17, "middle", italic=True)
    text(x + w / 2, y + head - 15, name, 22, "middle", BLUE, bold=True)
    top = y + head
    for i, line in enumerate(attributes):
        text(x + 14, top + 27 + i * LINE_H, line)
    if methods:
        top += attr_h
        out.append(f'<line x1="{x}" y1="{top}" x2="{x + w}" y2="{top}" stroke="{BLUE}" stroke-width="2"/>')
        for i, line in enumerate(methods):
            text(x + 14, top + 27 + i * LINE_H, line)
    return y + height


def link(points, start=None, dashed=False, arrow=False):
    """start : 'composition' ou 'aggregation' (losange au premier point)."""
    path = "M " + " L ".join(f"{x} {y}" for x, y in points)
    extra = ' stroke-dasharray="8 6"' if dashed else ""
    extra += ' marker-end="url(#arrow)"' if arrow else ""
    if start:
        extra += f' marker-start="url(#{start})"'
    out.append(f'<path d="{path}" fill="none" stroke="{BLUE}" stroke-width="2"{extra}/>')


def label(x, y, value, italic=False, anchor="start"):
    text(x, y, value, 18, anchor, italic=italic)


# ---------------------------------------------------------------- Classes
user_bottom = box(40, 40, 430, "User", [
    "- id : Integer {id}", "- name : String", "- email : String {unique}", "- passwordHash : String",
    "- createdAt : DateTime",
], ["+ seConnecter(motDePasse)", "+ seDeconnecter()", "+ roleDans(labo : Laboratory) : LabRole"])

membership_bottom = box(620, 40, 330, "Membership", [
    "- id : Integer {id}", "- role : LabRole",
], ["+ changerRole(r : LabRole)", "+ retirer()"])

lab_bottom = box(1120, 40, 470, "Laboratory", [
    "- id : Integer {id}", "- name : String", "- description : String [0..1]", "- createdAt : DateTime",
], ["+ ajouterMembre(email, role : LabRole)", "+ enregistrerMolecule(structure) : Molecule", "+ exporterCSV() : File"])

box(1760, 40, 380, "ActivityLog", [
    "- id : Integer {id}", "- action : String", "- subjectType : String", "- subjectId : Integer [0..1]",
    "- description : String", "- user : User [0..1]", "- createdAt : DateTime",
], ["+ enregistrer(action, sujet)"])

box(40, 350, 290, "Invitation", [
    "- id : Integer {id}", "- email : String", "- role : LabRole", "- expiresAt : DateTime",
])
label(345, 405, "laboratoire,", True); label(345, 430, "invitant : User", True)

box(620, 260, 330, "LabRole", ["owner", "admin", "researcher", "viewer"], enum=True)

box(40, 540, 430, "Report", [
    "- id : Integer {id}", "- title : String", "- objective : String [0..1]", "- conclusions : String [0..1]",
    "- snapshot : Json {readOnly}", "- createdBy : User [0..1]", "- createdAt : DateTime",
], ["+ figerDonnees(molecules : Molecule[1..20])", "+ imprimer()"])

project_bottom = box(620, 540, 420, "Project", [
    "- id : Integer {id}", "- name : String", "- description : String [0..1]",
    "- status : ProjectStatus = planning", "- createdBy : User [0..1]", "- createdAt : DateTime",
], ["+ ajouterMolecule(m : Molecule)", "+ retirerMolecule(m : Molecule)"])

box(660, 940, 340, "ProjectStatus", ["planning", "active", "on_hold", "completed", "archived"], enum=True)

box(1200, 540, 470, "Molecule", [
    "- id : Integer {id}", "- name : String", "- notes : String [0..1]", "- inputFormat : InputFormat",
    "- inputStructure : String", "- canonicalSmiles : String", "- structureHash : String",
    "- inchi : String [0..1]", "- inchiKey : String [0..1]", "- molblock2D : String", "- svg : String",
    "- formalCharge : Integer", "- aromaticAtomCount : Integer", "- stereochemistry : Json",
    "- warnings : Json", "- molecularFormula : String", "- molecularWeight : Double",
    "- exactMolecularWeight : Double", "- logP : Double", "- tpsa : Double", "- hBondDonors : Integer",
    "- hBondAcceptors : Integer", "- rotatableBonds : Integer", "- heavyAtomCount : Integer",
    "- ringCount : Integer", "- fractionCsp3 : Double", "- rdkitVersion : String",
    "- conformer3D : Json [0..1]", "- createdBy : User [0..1]",
], ["+ modifierStructure(structure, format)", "+ genererConformere3D() : Json", "+ estVerrouillee() : Boolean"])

box(1760, 580, 380, "MoleculeRevision", [
    "- id : Integer {id}", "- canonicalSmiles : String", "- descriptors : Json", "- rdkitVersion : String",
    "- createdBy : User [0..1]", "- createdAt : DateTime",
])

box(1760, 900, 380, "Measurement", [
    "- id : Integer {id}", "- property : String", "- value : Double", "- unit : String", "- method : String",
    "- conditions : String [0..1]", "- reference : String [0..1]", "- measuredOn : Date",
    "- createdBy : User [0..1]",
])

box(1760, 1340, 380, "InputFormat", ["smiles", "molfile"], enum=True)

# ---------------------------------------------------------------- Relations
# User 1 — 0..* Membership
link([(470, 120), (620, 120)])
label(482, 108, "1"); label(608, 108, "0..*", anchor="end"); label(545, 148, "adhère", True, "middle")

# Laboratory ◆ Membership
link([(1120, 120), (950, 120)], "composition")
label(1108, 108, "1", anchor="end"); label(962, 108, "1..*"); label(1035, 148, "compose", True, "middle")

# Laboratory ◆ ActivityLog
link([(1590, 120), (1760, 120)], "composition")
label(1602, 108, "1"); label(1748, 108, "0..*", anchor="end"); label(1675, 148, "journalise", True, "middle")

# Laboratory ◆ Report
link([(1120, 250), (1075, 250), (1075, 472), (360, 472), (360, 540)], "composition")
label(1105, 240, "1", anchor="end"); label(372, 526, "0..*"); label(480, 462, "archive", True)

# Laboratory ◆ Project
link([(1180, lab_bottom), (1180, 505), (900, 505), (900, 540)], "composition")
label(1192, lab_bottom + 40, "1"); label(912, 528, "0..*"); label(960, 530, "organise", True)

# Laboratory ◆ Molecule
link([(1430, lab_bottom), (1430, 540)], "composition")
label(1442, lab_bottom + 40, "1"); label(1442, 528, "0..*"); label(1442, 420, "possède", True)

# Project 0..1 — 0..* Report
link([(620, 680), (470, 680)])
label(608, 668, "0..1", anchor="end"); label(482, 668, "0..*"); label(545, 708, "concerne", True, "middle")

# Project ◇ Molecule
link([(1040, 680), (1200, 680)], "aggregation")
label(1052, 668, "0..*"); label(1188, 668, "0..*", anchor="end"); label(1120, 708, "regroupe", True, "middle")

# Molecule ◆ MoleculeRevision / Measurement
link([(1670, 680), (1760, 680)], "composition")
label(1680, 668, "1"); label(1754, 710, "1..*", anchor="end")
label(1715, 645, "historise", True, "middle")
link([(1670, 1040), (1760, 1040)], "composition")
label(1680, 1028, "1"); label(1754, 1070, "0..*", anchor="end")
label(1715, 1005, "mesurée", True, "middle")

# Dépendances vers les énumérations
link([(785, membership_bottom), (785, 260)], dashed=True, arrow=True)
link([(830, project_bottom), (830, 940)], dashed=True, arrow=True)
link([(1670, 1410), (1760, 1410)], dashed=True, arrow=True)

# Note
out.append(f'<path d="M 40 940 H 500 L 524 964 V 1090 H 40 Z" fill="#fffbe6" stroke="{BLUE}" stroke-width="1.5"/>')
out.append(f'<path d="M 500 940 V 964 H 524" fill="none" stroke="{BLUE}" stroke-width="1.5"/>')
for i, line in enumerate([
    "createdBy et user référencent un User", "(vide si le compte a été supprimé).",
    "Les descripteurs de Molecule sont calculés", "par RDKit ; Measurement est expérimental.",
]):
    text(58, 974 + i * 30, line, 18, italic=True)

DEFS = f"""<defs>
<marker id="composition" viewBox="0 0 26 14" refX="1" refY="7" markerWidth="26" markerHeight="14" markerUnits="userSpaceOnUse" orient="auto">
<path d="M1 7 L13 1 L25 7 L13 13 Z" fill="{BLUE}" stroke="{BLUE}"/></marker>
<marker id="aggregation" viewBox="0 0 26 14" refX="1" refY="7" markerWidth="26" markerHeight="14" markerUnits="userSpaceOnUse" orient="auto">
<path d="M1 7 L13 1 L25 7 L13 13 Z" fill="white" stroke="{BLUE}" stroke-width="1.5"/></marker>
<marker id="arrow" viewBox="0 0 16 16" refX="14" refY="8" markerWidth="16" markerHeight="16" markerUnits="userSpaceOnUse" orient="auto">
<path d="M2 2 L14 8 L2 14" fill="none" stroke="{BLUE}" stroke-width="2"/></marker>
</defs>"""

svg = (
    f'<svg xmlns="http://www.w3.org/2000/svg" width="{WIDTH}" height="{HEIGHT}" viewBox="0 0 {WIDTH} {HEIGHT}" '
    f'font-family="Arial, Helvetica, sans-serif">{DEFS}<rect width="100%" height="100%" fill="white"/>{"".join(out)}</svg>'
)
target = Path(__file__).with_name("diagramme-de-classes.svg")
target.write_text(svg, encoding="utf-8")
print(target)
