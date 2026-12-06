"""Génère diagramme-cas-utilisation.svg (notation UML). Usage : python docs/generer_cas_utilisation.py"""

from html import escape
from math import sqrt
from pathlib import Path

WIDTH, HEIGHT = 1900, 2410
BLUE, FILL = "#174a82", "#d6e8fa"
LEFT, RIGHT, ACTOR_X = 620, 1230, 140
A, B, C = 180, 360, 450  # décalages verticaux dus aux cas ajoutés
out: list[str] = []


def text(x, y, value, size=19, anchor="middle", color="#1a1a1a", bold=False, italic=False):
    style = (' font-weight="bold"' if bold else "") + (' font-style="italic"' if italic else "")
    out.append(f'<text x="{x}" y="{y}" font-size="{size}" text-anchor="{anchor}" fill="{color}"{style}>{escape(value)}</text>')


def line(points, dashed=False, marker=None):
    path = "M " + " L ".join(f"{x} {y}" for x, y in points)
    extra = ' stroke-dasharray="8 6"' if dashed else ""
    extra += f' marker-end="url(#{marker})"' if marker else ""
    out.append(f'<path d="{path}" fill="none" stroke="{BLUE}" stroke-width="1.8"{extra}/>')


def use_case(x, y, name):
    rx = 220 if x == LEFT else 200
    out.append(f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="34" fill="{FILL}" stroke="{BLUE}" stroke-width="2"/>')
    text(x, y + 7, name)


def actor(x, y, name, stereotype=None):
    out.append(f'<g fill="none" stroke="{BLUE}" stroke-width="2.5"><circle cx="{x}" cy="{y - 40}" r="16" fill="{FILL}"/>'
               f'<path d="M{x} {y - 24}V{y + 14}M{x - 28} {y - 10}H{x + 28}M{x} {y + 14}L{x - 22} {y + 45}M{x} {y + 14}L{x + 22} {y + 45}"/></g>')
    if stereotype:
        text(x, y + 70, stereotype, 17, italic=True)
    text(x, y + (94 if stereotype else 72), name, 20, color=BLUE, bold=True)


def associate(actor_y, case_y):
    line([(ACTOR_X + 40, actor_y), (LEFT - 220, case_y)])


# ---------------------------------------------------------------- Frontière du système
out.append(f'<rect x="330" y="30" width="1200" height="2350" fill="white" stroke="{BLUE}" stroke-width="2"/>')
out.append(f'<rect x="330" y="30" width="1200" height="44" fill="{FILL}" stroke="{BLUE}" stroke-width="2"/>')
text(930, 60, "MolecuLab", 23, color=BLUE, bold=True)

# ---------------------------------------------------------------- Acteurs
VISITOR, VIEWER, RESEARCHER, ADMIN, OWNER = 265, 855, 1525, 1985, 2260
actor(ACTOR_X, VISITOR, "Visiteur")
actor(ACTOR_X, VIEWER, "Lecteur")
actor(ACTOR_X, RESEARCHER, "Chercheur")
actor(ACTOR_X, ADMIN, "Administrateur")
actor(ACTOR_X, OWNER, "Propriétaire")
for child, parent in [(RESEARCHER, VIEWER), (ADMIN, RESEARCHER), (OWNER, ADMIN)]:
    line([(ACTOR_X, child - 58), (ACTOR_X, parent + 84)], marker="triangle")
actor(1720, 660 + A, "Service scientifique", "«système»")

# ---------------------------------------------------------------- Cas d'utilisation
for y, name in [(130, "S'inscrire"), (220, "Se connecter"), (310, "Réinitialiser son mot de passe"), (400, "Accepter une invitation par e-mail")]:
    use_case(LEFT, y, name)
    associate(VISITOR, y)

for y, name in [
    (320 + A, "Créer ou quitter un laboratoire"), (410 + A, "Consulter le tableau de bord"),
    (500 + A, "Consulter la bibliothèque"), (590 + A, "Visualiser une molécule (2D / 3D)"),
    (680 + A, "Comparer des molécules"), (760 + A, "Consulter un rapport"),
    (850 + A, "Valider une structure et ses propriétés"),
    (940 + A, "Regrouper les molécules (K-Means)"), (1030 + A, "Gérer son profil et son mot de passe"),
]:
    use_case(LEFT, y, name)
    associate(VIEWER, y)

for y, name in [
    (980 + B, "Enregistrer une molécule"), (1070 + B, "Modifier une molécule"), (1160 + B, "Gérer les mesures expérimentales"),
    (1250 + B, "Gérer les projets"), (1340 + B, "Créer un rapport scientifique"), (1430 + B, "Supprimer ses enregistrements"),
]:
    use_case(LEFT, y, name)
    associate(RESEARCHER, y)

for y, name in [(1520 + B, "Modifier le laboratoire"), (1610 + B, "Gérer chercheurs et lecteurs"), (1700 + B, "Inviter un membre par e-mail"), (1790 + B, "Supprimer tout enregistrement")]:
    use_case(LEFT, y, name)
    associate(ADMIN, y)

for y, name in [(1790 + C, "Gérer admins et propriétaires"), (1875 + C, "Supprimer le laboratoire")]:
    use_case(LEFT, y, name)
    associate(OWNER, y)

for y, name in [
    (500 + A, "Exporter en CSV"), (590 + A, "Générer le modèle 3D"), (680 + A, "Calculer la similarité Tanimoto"),
    (760 + A, "Imprimer / enregistrer en PDF"), (850 + A, "Rechercher des molécules similaires"),
]:
    use_case(RIGHT, y, name)


# ---------------------------------------------------------------- include / extend
def extend(y):
    line([(RIGHT - 200, y), (LEFT + 220, y)], dashed=True, marker="arrow")
    text(935, y - 9, "«extend»", 17, italic=True)


for y in (500 + A, 590 + A, 760 + A, 850 + A):
    extend(y)

line([(LEFT + 220, 680 + A), (RIGHT - 200, 680 + A)], dashed=True, marker="arrow")
text(935, 671 + A, "«include»", 17, italic=True)

# Enregistrer et Modifier incluent la validation.
line([(LEFT + 220, 980 + B), (860, 980 + B), (860, 1080), (LEFT + 135, 1030 + round(34 * sqrt(1 - (135 / 220) ** 2)))], dashed=True, marker="arrow")
text(868, 1170, "«include»", 17, "start", italic=True)
bottom_right = 850 + A + 34 * sqrt(1 - (170 / 220) ** 2)
line([(LEFT + 220, 1070 + B), (960, 1070 + B), (960, 915 + A), (LEFT + 170, round(bottom_right))], dashed=True, marker="arrow")
text(968, 1260, "«include»", 17, "start", italic=True)

use_case(RIGHT, 330 + A, "Prédire la solubilité (ML)")
line([(RIGHT - 200, 330 + A), (LEFT + 170, 568 + A)], dashed=True, marker="arrow")
text(925, 420 + A, "«extend»", 17, "start", italic=True)
line([(RIGHT + 200, 330 + A), (1690, 590 + A)])

# ---------------------------------------------------------------- Acteur secondaire
for y in (590 + A, 680 + A):
    line([(RIGHT + 200, y), (1675, 660 + A)])
line([(RIGHT + 200, 850 + A), (1675, 680 + A)])
line([(780, 827 + A), (860, 805 + A), (1480, 805 + A), (1675, 670 + A)])

# Note
out.append(f'<path d="M 1030 1540 H 1456 L 1480 1564 V 1720 H 1030 Z" fill="#fffbe6" stroke="{BLUE}" stroke-width="1.5"/>')
out.append(f'<path d="M 1456 1540 V 1564 H 1480" fill="none" stroke="{BLUE}" stroke-width="1.5"/>')
for i, value in enumerate([
    "Précondition : tous les cas d'utilisation,", "sauf « S'inscrire » et « Se connecter »,",
    "exigent un utilisateur authentifié.", "Chaque acteur hérite des cas de l'acteur",
    "vers lequel pointe sa flèche.",
]):
    text(1048, 1574 + i * 30, value, 18, "start", italic=True)

DEFS = f"""<defs>
<marker id="arrow" viewBox="0 0 16 16" refX="14" refY="8" markerWidth="16" markerHeight="16" markerUnits="userSpaceOnUse" orient="auto">
<path d="M2 2 L14 8 L2 14" fill="none" stroke="{BLUE}" stroke-width="2"/></marker>
<marker id="triangle" viewBox="0 0 22 22" refX="20" refY="11" markerWidth="22" markerHeight="22" markerUnits="userSpaceOnUse" orient="auto">
<path d="M2 2 L20 11 L2 20 Z" fill="white" stroke="{BLUE}" stroke-width="2"/></marker>
</defs>"""

svg = (
    f'<svg xmlns="http://www.w3.org/2000/svg" width="{WIDTH}" height="{HEIGHT}" viewBox="0 0 {WIDTH} {HEIGHT}" '
    f'font-family="Arial, Helvetica, sans-serif">{DEFS}<rect width="100%" height="100%" fill="white"/>{"".join(out)}</svg>'
)
target = Path(__file__).with_name("diagramme-cas-utilisation.svg")
target.write_text(svg, encoding="utf-8")
print(target)
