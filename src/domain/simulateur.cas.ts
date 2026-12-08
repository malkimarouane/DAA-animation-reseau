// Dix cas de contrôle de la recette du lot 3 (brief §11) : valeurs attendues
// calculées indépendamment (Python, decimal, 50 chiffres) puis arrondies au
// centime. À comparer avec le moteur de tarification de la banque :
// docs/recette-simulateur.md.
import type { ParametresSimulation } from './simulateur';

export const CAS_CONTROLE: readonly (ParametresSimulation & { attendu: number })[] = [
  { prix: 220000, apport: 40000, duree: 60, taux: 6.2, easy: false, attendu: 3496.67 },
  { prix: 150000, apport: 30000, duree: 48, taux: 6.2, easy: true, attendu: 2500.00 },
  { prix: 98000, apport: 10000, duree: 36, taux: 5.9, easy: false, attendu: 2673.15 },
  { prix: 135000, apport: 20000, duree: 48, taux: 6.5, easy: false, attendu: 2727.22 },
  { prix: 185000, apport: 0, duree: 60, taux: 6.2, easy: false, attendu: 3593.80 },
  { prix: 260000, apport: 52000, duree: 72, taux: 6.8, easy: false, attendu: 3526.25 },
  { prix: 320000, apport: 64000, duree: 84, taux: 7.1, easy: false, attendu: 3876.25 },
  { prix: 119900, apport: 24000, duree: 60, taux: 5.5, easy: false, attendu: 1831.80 },
  { prix: 450000, apport: 90000, duree: 60, taux: 6.2, easy: false, attendu: 6993.34 },
  { prix: 210000, apport: 42000, duree: 36, taux: 0, easy: true, attendu: 4666.67 },
];
