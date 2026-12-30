import type { help as en } from "../en/help";

export const help: Record<keyof typeof en, string> = {
  "help.title": "Cómo se juega",
  "help.b1": "Todos empiezan la ronda con una carta. En tu turno robas otra carta o te plantas.",
  "help.b2":
    "Tus cartas numéricas son tus puntos. Si recibes un número que ya tienes, quedas fuera: nada en esta ronda.",
  "help.b3": "Los números altos abundan: hay doce 12, pero solo un 1.",
  "help.b4":
    "Siete cartas numéricas delante de ti terminan la ronda al instante y dan 15 puntos más.",
  "help.b5":
    "Tras una ronda en la que alguien llega a 200 puntos, gana el total más alto. Si hay empate, se juega otra ronda.",
  "help.numbers": "Números especiales",
  "help.zero": "Tu ronda vale 0 y no puedes plantarte, salvo que llegues a siete cartas.",
  "help.unlucky7": "Todas tus demás cartas desaparecen y solo queda este 7.",
  "help.lucky13": "Con esta carta puedes tener dos 13. Los dos cuentan.",
  "help.actions": "Cartas de acción",
  "help.justOneMore": "Ese jugador toma una carta más y después tiene que plantarse.",
  "help.flipFour": "Ese jugador toma cuatro cartas, una tras otra.",
  "help.swap": "Dos cartas de dos jugadores distintos cambian de sitio.",
  "help.steal": "Ese jugador le quita una carta a otra persona.",
  "help.discard": "Una carta de la mesa desaparece.",
  "help.minus": "Cartas negativas",
  "help.minus2": "Ese jugador pierde 2 puntos en esta ronda.",
  "help.minus4": "Ese jugador pierde 4 puntos en esta ronda.",
  "help.minus6": "Ese jugador pierde 6 puntos en esta ronda.",
  "help.minus8": "Ese jugador pierde 8 puntos en esta ronda.",
  "help.minus10": "Ese jugador pierde 10 puntos en esta ronda.",
  "help.half": "La suma de los números de ese jugador se divide por dos, redondeando hacia abajo.",
  "help.scoring": "Puntuación",
  "help.s1": "Suma tus números.",
  "help.s2":
    "Divide la suma por dos si tienes ½ y después resta tus cartas negativas. Nunca baja de 0, salvo en el modo despiadado.",
  "help.s3": "Siete cartas numéricas suman 15.",
  "help.s4": "Tus cartas aún pueden cambiar después de plantarte, hasta que termine la ronda.",
  "help.brutal":
    "Los puntos pueden ser negativos. Las cartas negativas pueden ir a quien ya está fuera, y esas cuentan. Las que tenía antes de quedar fuera, no. Con siete cartas puedes quitarle 15 puntos a alguien en vez de sumar 15.",
};
