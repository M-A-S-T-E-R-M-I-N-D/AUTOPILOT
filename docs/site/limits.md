<!--
SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
SPDX-License-Identifier: Apache-2.0
-->

# Set what a flight may use

Three limits, from the quickest to the most lasting. All amounts are list prices. On a subscription you do not pay them: they show how much of your plan a flight used.

## Limit one flight by number

1. Press the gear beside **Fire**.
2. In the list beside it, choose **by count**.
3. Set **Firings**, and the dollars each firing may use under **$ / firing**.
4. Read the sentence under the bar. It says what the whole flight may use. With more than one lane, every lane flies that many firings, and the sentence counts them all.

A firing that stops with unsaved work gets one short extension on top of that: [how much, for each model](models.md#what-one-firing-may-spend).

## Limit one flight by its total

1. Press the gear beside **Fire**.
2. In the list beside it, choose **by total $**.
3. Set **Stop at total $**.

The flight goes on, one firing after another. It ends when less is left than the dollars of one firing, or after {{totalFirings}} firings. So with a total of $10 and $5 for each firing, up to $5 can stay unused. A total that is not larger than one firing makes exactly one.

## Limit one project for good

Each project has a page of standing instructions, its SOUL. A line in it holds for every flight, and it can only lower a limit.

1. On the card of the project, press **view/edit SOUL**.
2. Press **Unlock to edit**.
3. Add a line of its own, such as `Budget: $5` or `Model: sonnet`.
4. Press **Propose edit**.
5. Open **SOUL proposal pending — review**, read the change, and press **ratify**.

Nothing changes before you ratify it. A flight can also propose a change to its SOUL, and that waits for you in the same place.

## See what was used

The card of the project and its flight log show the cost of every firing. Under the Fly bar, a line shows how full the limits of your Claude account are and when they reset, once a flight has heard it from Claude Code.

When the account runs dry in the middle of a flight, the flight waits for the reset. If that is more than six hours away, it ends and says when to come back.
