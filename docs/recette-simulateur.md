# Recette du simulateur Mourabaha — lot 3

Critère du brief (§11) : la mensualité produite par le simulateur est identique à celle du
moteur de tarification de la banque sur dix cas de contrôle.

Formule (§8.5) : `capital = prix − apport`, `i = taux / 12 / 100`,
`mensualité = capital × i / (1 − (1 + i)^(−durée))`, et `capital / durée` en Mourabaha Easy.
Les valeurs ci-dessous sont calculées indépendamment (précision 50 chiffres, arrondi au centime)
et vérifiées par `npm test` (`src/domain/simulateur.test.ts`). L'application affiche la mensualité
arrondie au dirham.

| Cas | Prix (DH) | Apport (DH) | Durée | Taux annuel | Easy | Mensualité application | Moteur banque | Écart |
|---|---:|---:|---:|---:|:---:|---:|---:|---:|
| 1 | 220 000 | 40 000 | 60 | 6,2 % | non | 3 496,67 | | |
| 2 | 150 000 | 30 000 | 48 | — | oui | 2 500,00 | | |
| 3 | 98 000 | 10 000 | 36 | 5,9 % | non | 2 673,15 | | |
| 4 | 135 000 | 20 000 | 48 | 6,5 % | non | 2 727,22 | | |
| 5 | 185 000 | 0 | 60 | 6,2 % | non | 3 593,80 | | |
| 6 | 260 000 | 52 000 | 72 | 6,8 % | non | 3 526,25 | | |
| 7 | 320 000 | 64 000 | 84 | 7,1 % | non | 3 876,25 | | |
| 8 | 119 900 | 24 000 | 60 | 5,5 % | non | 1 831,80 | | |
| 9 | 450 000 | 90 000 | 60 | 6,2 % | non | 6 993,34 | | |
| 10 | 210 000 | 42 000 | 36 | — | oui | 4 666,67 | | |

À faire avant la mise en production (§10.3) : faire valider par la Conformité les libellés,
la mention légale et le taux indicatif de 6,2 % (`TAUX_DEFAUT`, `src/domain/simulateur.ts`) ;
faire confirmer par le CSO le paramétrage Mourabaha Easy. Si le moteur arrondit autrement
(par exemple au dirham supérieur, ou en période de différé), l'indiquer ici : la formule sera alignée.
