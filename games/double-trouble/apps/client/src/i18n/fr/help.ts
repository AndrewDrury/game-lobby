import type { help as en } from "../en/help";

export const help: Record<keyof typeof en, string> = {
  "help.title": "Comment jouer",
  "help.b1":
    "Chacun commence la manche avec une carte. À ton tour, tu pioches une autre carte ou tu restes.",
  "help.b2":
    "Tes cartes numérotées sont tes points. Si tu reçois un nombre que tu as déjà, tu es éliminé : rien pour cette manche.",
  "help.b3": "Les grands nombres sont fréquents : il y a douze 12, mais un seul 1.",
  "help.b4":
    "Sept cartes numérotées devant toi terminent la manche aussitôt et donnent 15 points de plus.",
  "help.b5":
    "Après une manche où quelqu'un atteint 200 points, le plus haut total gagne. En cas d'égalité, on rejoue une manche.",
  "help.numbers": "Nombres spéciaux",
  "help.zero": "Ta manche vaut 0 et tu ne peux pas rester, sauf si tu atteins sept cartes.",
  "help.unlucky7": "Toutes tes autres cartes disparaissent, seul ce 7 reste.",
  "help.lucky13": "Avec cette carte, tu peux avoir deux 13. Les deux comptent.",
  "help.actions": "Cartes action",
  "help.justOneMore": "Ce joueur prend encore une carte, puis doit rester.",
  "help.flipFour": "Ce joueur prend quatre cartes, l'une après l'autre.",
  "help.swap": "Deux cartes de deux joueurs différents changent de place.",
  "help.steal": "Ce joueur prend une carte à quelqu'un d'autre.",
  "help.discard": "Une carte sur la table disparaît.",
  "help.minus": "Cartes moins",
  "help.minus2": "Ce joueur perd 2 points dans cette manche.",
  "help.minus4": "Ce joueur perd 4 points dans cette manche.",
  "help.minus6": "Ce joueur perd 6 points dans cette manche.",
  "help.minus8": "Ce joueur perd 8 points dans cette manche.",
  "help.minus10": "Ce joueur perd 10 points dans cette manche.",
  "help.half": "La somme des nombres de ce joueur est divisée par deux, arrondie vers le bas.",
  "help.scoring": "Calcul des points",
  "help.s1": "Additionne tes nombres.",
  "help.s2":
    "Divise la somme par deux si tu as ½, puis retire tes cartes moins. Jamais sous 0, sauf en mode impitoyable.",
  "help.s3": "Sept cartes numérotées ajoutent 15.",
  "help.s4":
    "Tes cartes peuvent encore changer après que tu es resté, jusqu'à la fin de la manche.",
  "help.brutal":
    "Les scores peuvent être négatifs. Les cartes moins peuvent aller aux joueurs éliminés, et celles-là comptent. Celles qu'ils avaient avant ne comptent plus. Avec sept cartes, tu peux retirer 15 points à quelqu'un au lieu d'en gagner 15.",
};
