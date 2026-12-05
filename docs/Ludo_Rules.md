# RETRO LUDO '42: Rules and Arena Protocols

This document describes the rules the engine enforces. It uses the same terms as
the in-game rules deck. The standard rules apply unless a room mutation says
otherwise. Room mutations are listed in [section 8](#8-room-mutations).

## Contents

1. [Terms and objective](#1-terms-and-objective)
2. [Board route and setup](#2-board-route-and-setup)
3. [Turn order and dice](#3-turn-order-and-dice)
4. [Movement and capture](#4-movement-and-capture)
5. [Star spaces](#5-star-spaces)
6. [Blockades](#6-blockades)
7. [Home lane and home triangle](#7-home-lane-and-home-triangle)
8. [Room mutations](#8-room-mutations)
9. [Clash System](#9-clash-system)
10. [No Safe Zones](#10-no-safe-zones)
11. [Free Exit](#11-free-exit)
12. [Game Animations](#12-game-animations)
13. [Quick reference](#13-quick-reference)

---

## 1. Terms and objective

| Term | Meaning |
| --- | --- |
| Starting Area | The four-piece bay where a squad begins. The board's seat labels still read PRISON. |
| Track | The shared 52-space loop around the board. |
| Track position | One of the 52 shared squares on the loop. A squad's own step number is counted from its start square. |
| Start square | The star square where one squad enters the track. |
| Home lane | The five coloured squares that lead to a squad's home triangle. |
| Home Triangle | The final square in the centre of the board. |
| Piece | One of the four figures a squad moves. |
| Defender | The squad that already occupies a square. |
| Attacker | The squad that lands on that square. |
| Blockade | Two or more pieces of the same squad on one main-track square, when the square is not a protected star. |
| Wall | A blockade that an attacker tries to break in Clash Mode, with one clash per defender. |
| Safe star | One of the eight star-marked squares on the track. |

A squad consists of one player and four pieces. The objective is to move all
four pieces from the Starting Area to the Home Triangle before any other squad.

A piece travels **57 steps** from the Starting Area to the Home Triangle:

- 51 main-track steps (step 1 is the start square);
- 5 steps along the squad's home lane;
- 1 final step into the Home Triangle.

```mermaid
flowchart LR
    P["Starting Area<br/>step 0"] -->|"roll a 6<br/>(standard room)"| S["Start square<br/>step 1"]
    S --> T["Main track<br/>steps 2-51"]
    T --> L["Home lane<br/>steps 52-56"]
    L --> G["Home Triangle<br/>step 57"]
```

| Step | Zone | Who may occupy it |
| --- | --- | --- |
| 0 | Starting Area | The owning squad only |
| 1-51 | Main track | Every squad |
| 52-56 | Home lane | The owning squad only |
| 57 | Home Triangle | The owning squad only |

The shortest possible match moves each piece 57 steps: **228 steps** for four
pieces. Captures and blocked moves usually make a real match longer.

---

## 2. Board route and setup

```mermaid
flowchart TD
    A["Starting Area<br/>4 pieces"] --> B["Start square<br/>step 1"]
    B --> C["Main track<br/>steps 1-51"]
    C --> D{"Reach the<br/>home lane?"}
    D -->|"Yes"| E["Home lane<br/>steps 52-56"]
    D -->|"No"| C
    E --> F["Home Triangle<br/>step 57"]
    F --> G{"All 4 pieces<br/>at step 57?"}
    G -->|"No"| C
    G -->|"Yes"| H["Match won"]
```

Each player chooses one colour: **red, green, yellow, or blue**. The four
pieces of that colour begin in its Starting Area. Two to four squads may play,
depending on the room.

---

## 3. Turn order and dice

Turn order follows the fixed colour sequence:

```text
blue -> red -> green -> yellow -> blue
```

A colour with no seated player is skipped. Seat position at the table does not
change the order. The first active colour in that sequence takes the first turn.

On a turn, the player rolls one six-sided die. A roll produces one of four
outcomes:

```mermaid
flowchart TD
    R["Roll one die"] --> S{"Is the result 6?"}
    S -->|"No"| M["Move one legal piece<br/>the full distance"]
    S -->|"Yes, first or second 6"| B["Move one legal piece<br/>or enter the track"]
    S -->|"Yes, third 6 in a row"| L["Turn ends<br/>no move"]
    B --> X["Bonus roll"]
    X --> R
    M --> E["Turn ends"]
    L --> E
```

### 3.1 Entering the track

In a standard room, a piece leaves the Starting Area only on a roll of **6**.
The piece lands on its own start square at **step 1**. The six is spent on the
entry; it does **not** move the piece six steps. The player then takes the bonus
roll.

### 3.2 Consecutive sixes

- A first or second consecutive 6 earns a bonus roll.
- A third consecutive 6 ends the turn immediately. The player does not move and
  does not roll again.
- The count resets when the player's turn ends.

### 3.3 No legal move

If no piece can move, the turn passes automatically. If the roll was a 6, the
player keeps the bonus roll even when no piece could move.

---

## 4. Movement and capture

### 4.1 Movement

A piece moves forward along its own route by the exact number on the die. It may
not move past the Home Triangle. A move that would overshoot the Home Triangle
is not legal for that piece, so the player must choose another legal move or
pass.

### 4.2 Capture

A capture occurs only when an attacker **lands exactly** on a square occupied by
one or more opponents, and the landing is a legal attack. Passing over a square
never captures anything.

```mermaid
flowchart TD
    A["Attacker lands on a square"] --> B{"What occupies the square?"}
    B -->|"Nothing"| C["Move ends"]
    B -->|"One opponent<br/>ordinary square"| D["Capture<br/>defender returns to its Starting Area"]
    B -->|"One opponent<br/>safe star"| E["Both pieces share the square"]
    B -->|"A wall<br/>2+ same-colour opponents"| F["Move is blocked<br/>unless Clash Mode and a token allow the attempt"]
    D --> G["Attacker earns a bonus roll"]
    C --> H["Turn ends unless the roll was a 6"]
    E --> H
    F --> H
```

A capture sends every defender on the square back to **step 0**. The attacker
earns one bonus roll. If the attacker loses a clash, the attacker does not earn
a bonus roll, even when the original roll was a 6.

On an unprotected square, a landing can hold two defenders of different colours.
That is not a wall: a wall requires two or more pieces of the **same** squad. In
Clash Mode the attacker fights one clash per defender; without Clash Mode, the
landing captures every opponent on the square.

---

## 5. Star spaces

The main track has eight star spaces at these shared track positions:

```text
1, 9, 14, 22, 27, 35, 40, 48
```

Each squad's start square is one of the eight stars. On a star space:

1. A piece cannot be captured.
2. Pieces from different squads may share the square.
3. Two or more pieces of the same squad do **not** form a blockade.

```text
Safe star — two squads share one square:

Track positions:  26    27*   28
Cells:           [  ]  [RG]  [  ]

R = red piece, G = green piece, * = star
Result: no capture. Both pieces remain on the star.
```

A star protects only the piece that stands on it. It does not protect a piece
that is merely passing through.

---

## 6. Blockades

### 6.1 Forming a blockade

Two or more pieces of the **same squad** on one main-track square form a
blockade, unless the square is a protected star. A player may move a second
piece onto a square already occupied by their own piece.

```text
Blockade — two red pieces on one track square:

Track positions:  16    17    18    19    20
Cells:           [  ]  [RR]  [  ]  [  ]  [  ]

RR = two red pieces. Track position 17 holds a red blockade.
```

### 6.2 Effect

An opponent cannot:

- pass over the blockade square;
- land on it, unless Clash Mode and a Wall Breaker token allow the attack;
- capture it with an ordinary landing;
- share the blockade square.

The blockade does not block its own squad.

```text
Blocked landing — a blockade on the landing square:

Red at step 24 rolls 4 and wants step 28.
Track positions:  24    25    26    27*   28
Cells:           [R ]  [  ]  [  ]  [  ]  [BB]

The move would land on step 28, which holds a blue blockade.
The move is not legal. Red cannot land on the blockade.

Blocked crossing — a blockade before the landing square:

Red at step 24 rolls 6 and wants step 30.
Track positions:  24    25    26    27*   28    29    30
Cells:           [R ]  [  ]  [  ]  [  ]  [BB]  [  ]  [  ]

The path would cross step 28, which holds a blue blockade.
The move is not legal. Red cannot pass the blockade.
```

### 6.3 Where blockades do not form

- **Safe stars.** Same-squad pieces may share a star, but the stack does not
  block anyone.
- **Home lane and Home Triangle.** Blockades exist only on the main track.
- **Mixed colours.** Two pieces of different colours are not a blockade and are
  not a wall.

A blockade is strong, but it also keeps two of the squad's pieces on one square.
That trade-off is the cost of the defence.

---

## 7. Home lane and home triangle

### 7.1 Home lane

Each squad has a five-square home lane in its own colour. Only that squad may
enter the lane. A piece in its home lane cannot be captured, and a same-squad
stack there is safe but does not block movement.

```text
Home lane — only red may enter:

Step:   51    52    53    54    55    56    57
Cells: [  ]  [R ]  [R ]  [  ]  [  ]  [  ]  [H ]

R = red piece, H = Home Triangle
Green can never land on steps 52-56.
```

### 7.2 Home Triangle

The Home Triangle is step 57. A piece enters it only with the **exact** roll
needed to reach step 57.

```text
Exact entry:

A red piece stands on step 55.
Step:   55    56    57
Cells: [R ]  [  ]  [H ]

Roll 2 -> the piece enters the Home Triangle.
Roll 3, 4, 5, or 6 -> that piece cannot move.
```

A piece in the Home Triangle stays there for the rest of the match. The first
squad to place all four pieces on step 57 wins.

---

## 8. Room mutations

The host may enable these room rules before the match starts. Each mutation is
independent unless a rule below says otherwise.

| Mutation | Default | Effect |
| --- | --- | --- |
| Clash Mode | Off | A capture becomes a letter race described in [section 9](#9-clash-system). |
| No Safe Zones | Off | Star spaces stop protecting pieces, including stacked pieces. |
| Free Exit | Off | Any roll may leave the Starting Area. |
| Clash Multi-Spectrum Hop | Off | The required clash letter changes once or twice. Requires Clash Mode. |
| Game Animations | On | Plays the attack, clash, and goal scenes. This is presentation only and does not change a rule. |

```mermaid
flowchart TD
    A["Standard room"] --> B{"Host enables a mutation"}
    B --> C["Clash Mode<br/>capture becomes a letter race"]
    B --> D["No Safe Zones<br/>stars stop protecting"]
    B --> E["Free Exit<br/>any roll leaves the Starting Area"]
    C --> F["Clash Multi-Spectrum Hop<br/>letters change during the race"]
    C --> G["Wall Breaker<br/>token-based wall attack"]
```

---

## 9. Clash System

Clash Mode changes one moment: a landing that would capture. The rest of the
turn works normally.

### 9.1 When a clash starts

A clash starts when an attacker's move **lands on a main-track square that is not
a protected star, occupied by one or more opponents**. A piece that merely
passes over an occupied square does not start a clash.

- One defender: one clash.
- Two defenders of different colours: one clash per defender, fought in order.
- A wall of two or more same-colour defenders: one clash per defender, and the
  attempt requires one Wall Breaker token.

### 9.2 Timeline

All times are measured from the start of the clash.

```text
0.0 s          1.5 s           4.5 s                       9.5 s
|-- CLASH! ----|-- 3-2-1 -----|-- press window, 5 s -------|
                                                          |
                                      +1.5 s for each letter switch
```

1. **Reveal (1.5 s).** The screen shows `CLASH!` and the two roles: defender and
   attacker. The required letters are hidden.
2. **Countdown (3 s).** The screen counts down from three. The letters remain
   hidden.
3. **Press window (5 s).** Both sides press their letter. The first side to fill
   its meter wins.
4. **Resolution.** The result card names the winner and the loser.

A letter switch adds **1.5 seconds** to the press window. One switch makes the
window 6.5 seconds; two switches make it 8 seconds.

### 9.3 Pressing

The defender and the attacker each receive one letter.

- **Keyboard:** press the letter shown for your side.
- **Touch screen:** tap the circle that shows your letter. One tap counts as
  1.5 presses.
- The server accepts at most one press about every 110 ms per side.
- A press for the wrong letter does not count.

The meter target is 42 accepted presses in a 5-second window. It scales with the
window:

| Letter switches | Press window | Target |
| --- | --- | --- |
| 0 | 5.0 s | 42 |
| 1 | 6.5 s | 55 |
| 2 | 8.0 s | 67 |

The default touch letters are:

```text
Defender  Q W E A S D Z X C
Attacker  U I O H J K B N M
```

### 9.4 Outcome

```mermaid
flowchart TD
    A["Clash resolved"] --> B{"Who filled the meter first?"}
    B -->|"Attacker"| C["Defenders on the square go to step 0"]
    C --> D["Attacker stays on the square"]
    D --> E["Attacker earns a bonus roll"]
    B -->|"Defender"| F["Attacker goes to step 0"]
    F --> G["Defender stays on the square"]
    G --> H["Attacker's turn ends<br/>no bonus roll"]
```

If the press window expires before either side fills its meter, the side with
more accepted presses wins. A tie goes to the attacker.

### 9.5 Walls and clash chains

A wall is a blockade: two or more pieces of the **same** defending squad on one
square. A clash against a wall is a chain: one clash for each defender on that
square.

```mermaid
flowchart TD
    A["Attacker lands on a wall<br/>spends 1 Wall Breaker token"] --> B["Round 1<br/>fight defender 1"]
    B -->|"Win"| C{"More defenders?"}
    C -->|"Yes"| D["Next round<br/>fight the next defender"]
    D -->|"Win"| C
    C -->|"No"| E["Wall broken<br/>all defenders go to step 0"]
    B -->|"Lose"| F["Wall holds<br/>attacker goes to step 0"]
    D -->|"Lose"| F
```

- The attacker must win **every** round to break the wall.
- A defender beaten in an earlier round stays at step 0 even if the wall
  eventually holds.
- Breaking a wall returns no token. An attacker that beats a single defender
  returns one: see [section 9.6](#96-wall-breaker).
- A mixed-colour pair is not a wall, so it does not require a token.

### 9.6 Wall Breaker

Wall Breaker is the token that allows an attack on a wall in Clash Mode.

**Starting stock.** Each player begins with **one** token. A player may hold at
most **three**.

**When a token is required.** Any landing on a wall costs one token, whether the
attacking piece comes from the track or directly from the Starting Area.

**Arming the token.** The player arms the Wall Breaker switch in the token
column beside the roster, then selects the piece that makes the attack. The arm
lasts one turn. Selecting an unarmed piece against a wall is refused.

**Spending the token.** The token is spent when the attack begins. It is not
returned if the attacker loses the clash.

**Recovering a token.** An attacker who wins a clash against **exactly one**
defender returns one token, up to the three-token limit. Breaking a wall does not
return a token.

**Exact landing only.** The roll must reach the wall by itself. A token buys the
landing, never a crossing:

```text
Allowed: the roll lands exactly on the wall.

Step:   20    21    22    23    24
Cells: [R ]  [  ]  [  ]  [  ]  [BB]
Roll 4 -> red lands on the blue wall and spends one token.

Not allowed: a wall stands before the landing square.

Step:   20    21    22    23    24
Cells: [R ]  [  ]  [BB]  [  ]  [  ]
Roll 4 -> the piece would cross step 22. The move is not legal.
```

**Protected stars.** A same-squad stack on a protected star is not a wall and is
not a valid target. A star that has lost its protection under No Safe Zones may
hold a breakable wall.

**Skip.** When every legal move is a token-priced wall attack, the interface
offers `SKIP`. Skip passes the turn and keeps the token. It is not offered while
an ordinary move exists.

### 9.7 Clash Multi-Spectrum Hop

This mutation requires Clash Mode. The host chooses one or two switches per
clash.

- The required letter changes at the scheduled switch.
- A warning appears before every switch.
- The touch pad redraws its letters at the switch.
- The press window grows by 1.5 seconds per switch, and the target grows with it.

A press for the old letter stops counting once the switch occurs.

---

## 10. No Safe Zones

No Safe Zones removes the protection of the eight star spaces.

```text
Standard room:                  No Safe Zones:
        ★                               ★
    [ R ] [ G ]                    [ R ] -> [ G ]
    share, no capture              capture is allowed
```

Under this mutation:

- A piece on any main-track square may be captured, including its own start
  square.
- A star no longer allows pieces of different squads to share in safety. The
  landing follows the ordinary capture rule.
- Two pieces of the same squad on a star now form a wall that blocks the path.
- Under this mutation, that star wall can be attacked in Clash Mode with a Wall
  Breaker token, like a wall on an ordinary square. With the standard rules, a
  same-squad stack on a star is not a wall at all.
- The home lane and Home Triangle still protect their owner's pieces.

A protected star is never a valid Wall Breaker target. Turning off No Safe Zones
restores that protection.

---

## 11. Free Exit

Free Exit changes how a piece leaves the Starting Area.

**Standard room.** A piece leaves only on a 6 and lands on step 1.

**Free Exit.** Any roll opens the Starting Area. The piece lands on the step
shown by the roll:

```text
Roll 1 -> step 1
Roll 2 -> step 2
Roll 5 -> step 5
Roll 6 -> step 6
```

The exit is an ordinary move from step 0:

- The piece fights only the square it lands on.
- A wall before the landing square blocks the exit. Clash Mode does not change
  that, because the token buys a landing, not a crossing.
- A wall exactly on the landing square can be attacked in Clash Mode. The
  attempt still requires an armed Wall Breaker token.
- A same-squad stack on a protected star does not block the exit, because it is
  not a wall under the standard rules.
- A 6 still earns its bonus roll.

Free Exit does not change the three-six rule, the exact home entry, or the
capture rule.

---

## 12. Game Animations

Game Animations is a presentation rule. It changes what the client shows, not
who wins.

| Setting | Capture | Clash | Goal |
| --- | --- | --- | --- |
| On | Attack flash card | Attack, jail, and wall scenes | Goal confetti or ramp card |
| Off | Text-only result | Text-only result | Text-only result |

The engine resolves the same move, the same capture, and the same clash in both
settings. Turning animations off only shortens the result card.

---

## 13. Quick reference

### 13.1 Core rules

| Rule | Summary |
| --- | --- |
| Objective | Move all four pieces to step 57 before any other squad |
| Route | 51 track steps + 5 home-lane steps + 1 Home Triangle step = 57 |
| Turn order | Blue, red, green, yellow; skip colours with no player |
| Entering the track | Roll a 6; the piece lands on step 1 |
| Consecutive sixes | First and second earn a bonus roll; a third ends the turn |
| Capture | Land exactly on an attackable square; its defenders return to step 0 |
| Capture bonus | A won capture earns one bonus roll |
| Star space | Safe from capture; different squads may share |
| Blockade | Two or more same-squad pieces on one unprotected main-track square block opponents |
| Home lane | Only the owning squad may enter; no capture inside |
| Home Triangle | Exact roll required; a piece there never moves again |
| No legal move | The turn passes; a 6 still earns its bonus roll |

### 13.2 Bonus rolls

| Situation | Another roll? |
| --- | --- |
| Roll a 6 (first or second in a row) | Yes |
| Win a capture | Yes |
| Break a wall | Yes |
| Roll a third 6 in a row | No; the turn ends |
| Lose a clash as the attacker | No; the turn ends |
| Ordinary move without a 6 or capture | No; the turn ends |
| No legal move, and the roll was not a 6 | No; the turn passes |
| No legal move, and the roll was a 6 | Yes |

### 13.3 Room mutation summary

| Mutation | What changes | What does not change |
| --- | --- | --- |
| Clash Mode | A capture becomes a letter race | Movement, home entry, bonus-roll rules |
| No Safe Zones | Stars no longer protect any piece, stacked pieces included | Home-lane and Home Triangle safety |
| Free Exit | Any roll may leave the Starting Area | Exact home entry, three-six rule |
| Multi-Spectrum Hop | The clash letter changes once or twice | The rest of the clash |
| Wall Breaker | A token allows an attack on a wall | The need for an exact landing |
| Game Animations | The result presentation | Every rule and outcome |
