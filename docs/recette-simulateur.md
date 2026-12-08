# Recette du simulateur Mourabaha Auto segmenté

Référence : classeur **SIMULATEUR AUTO BON.xlsx** (feuilles « Paramètres » et « Mourabaha Basique »),
reçu le 8 décembre 2026. Le simulateur de l'application en reproduit les formules
(`src/domain/simulateur.ts`) :

| Grandeur | Formule de l'Excel | Application |
|---|---|---|
| Montant de la Mourabaha | `MAX(0 ; prix − avance)` | `montantMourabaha` |
| Mensualité | `PMT(taux TTC du segment / 12 ; durée ; −montant)` | `ligne().mensualite` |
| Prime Takaful | `montant × taux Takaful annuel / 12` | `ligne().takaful` |
| Mensualité totale | `mensualité + prime Takaful` | `ligne().mensualiteTotale` |
| Marge DAA | `mensualité × durée − montant` | `ligne().marge` |
| Prix de revente | `prix + marge DAA` | `ligne().prixRevente` |
| Éligible | `durée ≤ durée max du segment` | `ligne().eligible` |

Les taux par segment et le coefficient de TVA restent internes au module : ils ne sont ni
affichés, ni exportés, ni transmis dans les liens partagés. La **Mourabaha Easy** n'est pas
calculée : l'application affiche « À voir directement avec votre concessionnaire ».

Mise à jour des conditions : modifier les constantes en tête de `src/domain/simulateur.ts`
(équivalent de la feuille « Paramètres »), puis régénérer les cas ci-dessous.

## Dix cas de contrôle

Valeurs produites par le classeur lui-même (type client, prix et avance saisis, formules
recalculées par LibreOffice), comparées au centime sur **toutes les durées éligibles** par
`npm test` (`src/domain/simulateur.test.ts`, données dans `src/domain/simulateur.cas.ts`).
Ci-dessous, la mensualité totale (Takaful compris) :

| Cas | Type client | Prix | Avance | 12 | 24 | 36 | 48 | 60 | 72 | 84 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | Salarié et Retraité | 350 000 | 0 | 30 573,88 | 15 958,16 | 11 095,81 | 8 671,78 | 7 223,05 | non | non |
| 2 | Fonctionnaire | 350 000 | 0 | 30 396,32 | 15 783,47 | 10 919,55 | 8 492,84 | 7 041,02 | 6 076,61 | 5 390,72 |
| 3 | Professionnel vie privée | 350 000 | 0 | 30 573,88 | 15 958,16 | 11 095,81 | 8 671,78 | 7 223,05 | non | non |
| 4 | Société | 350 000 | 0 | 30 734,18 | 16 116,38 | 11 255,94 | 8 834,79 | 7 389,34 | non | non |
| 5 | Salarié et Retraité | 220 000 | 40 000 | 15 723,71 | 8 207,06 | 5 706,42 | 4 459,77 | 3 714,71 | non | non |
| 6 | Fonctionnaire | 185 000 | 25 000 | 13 895,46 | 7 215,30 | 4 991,79 | 3 882,44 | 3 218,75 | 2 777,88 | 2 464,33 |
| 7 | Professionnel vie privée | 119 900 | 24 000 | 8 377,24 | 4 372,54 | 3 040,25 | 2 376,07 | 1 979,12 | non | non |
| 8 | Société | 450 000 | 90 000 | 31 612,30 | 16 576,85 | 11 577,53 | 9 087,22 | 7 600,46 | non | non |
| 9 | Fonctionnaire | 98 000 | 10 000 | 7 642,50 | 3 968,42 | 2 745,49 | 2 135,34 | 1 770,31 | 1 527,83 | 1 355,38 |
| 10 | Société | 260 000 | 52 000 | 18 264,89 | 9 577,74 | 6 689,24 | 5 250,39 | 4 391,38 | non | non |

Résultat : 10 cas sur 10 identiques à l'Excel au centime, pour la mensualité, la prime
Takaful, la mensualité totale, le prix de revente et la marge.

Non repris : la « Remise Dar Al Amane sur le prix total remisé » (5,5 %) figure dans la feuille
Paramètres mais n'est utilisée par aucune formule du classeur.
