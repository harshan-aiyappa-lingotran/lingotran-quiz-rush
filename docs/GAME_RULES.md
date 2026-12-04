# Game rules

These are the rules the database enforces. If this page and `supabase/migrations/20261204000300_engine.sql`
ever disagree, the SQL wins. Please fix this page when that happens.

The code and these docs say **round** (the `rounds` table, `round_count`). Screens say **question** for the
same thing, because hosts found "round" confusing: "Number of questions", "Question 2 of 10", "Next question".

## Joining

- The host creates a game and gets a **6-character room code**. Codes use `A–Z` and `2–9` without the
  look-alike characters `I`, `O`, `0` and `1`. Players type the code or scan the QR code.
- **Nickname:** 2–20 characters. Letters from any language are welcome (for example "Zoë", "अनन्या" or "李华").
  Nicknames must contain a letter or digit, can't use any of ``< > { } [ ] \ / @ # $ % ^ & * = + | ~ ` "``,
  and can't contain blocked words, even when the word is hidden with dots or capitals.
  Nicknames are unique per game, ignoring case.
- **Avatar:** one of 20 built-in animal and character avatars.
- **Late join:** with `allow_late_join` on (the default), players can join a game that has started.
- **Player cap:** `max_players`, default 150.
- **Teams:** with `teams` set to 2, 3 or 4, players are spread across teams in join order:
  Blue Comets, Violet Volts, Coral Crushers and Mint Mavericks.
- **Reconnect:** a player who refreshes or comes back on the same device continues as the same player.

## Game flow

```
created ──open lobby──► waiting ──start──► in_progress ◄──pause/resume──► paused
                                               │
                     last round / host ends / 24 h expiry
                                               ▼
                                           completed
```

Each round moves through: **get ready** (`active`, the `read_seconds` read time) → **answering** (`voting`) → **revealed** → **completed**.

- The first round always gets at least 3 seconds of get-ready time.
- **Reveal** happens when the host presses Reveal, when time runs out, or, with `auto_reveal` on, as soon as
  every player has answered.
- **Next** moves on. Pressing Next on a round that is still open reveals and scores it first.
- **Pause** freezes the clock. Answers are rejected while paused, and deadlines move forward on resume.
- A game expires 24 hours after it was created.

## Settings

The host can change these when creating a game. Out-of-range values are clamped.

| Setting | Default | Range | Meaning |
|---|---|---|---|
| `rounds` | 10 | 1–30 | Number of questions taken from the pack |
| `duration_seconds` | 20 | 5–180 | Answer time per round |
| `read_seconds` | 3 | 0–10 | Get-ready time before answers open |
| `discussion_seconds` | 60 | 15–600 | Length of discussion rounds |
| `submission_seconds` | 180 | 30–900 | Two Truths writing time |
| `leaderboard` | `after_reveal` | `always`, `after_reveal`, `end` | When players see the standings |
| `teams` | 0 | 0, 2, 3, 4 | Team play |
| `speed_bonus` | on | | Speed bonus in Rapid Fire and Guess the Emoji |
| `max_players` | 150 | 2–200 | Player cap |
| `allow_late_join` | on | | Join after the start |
| `auto_reveal` | on | | Reveal early once everyone has answered |
| `live_results` | on | | Show the live A/B split during poll rounds |
| `shuffle` | off | | Shuffle the pack's question order |
| `use_player_submissions` | on | | Two Truths: play the players' own statements |
| `max_attempts` | 3 | 1–5 | Guesses per round in Who Am I and Guess the Emoji |

Mode defaults that override the table:

| Mode | Defaults |
|---|---|
| Would You Rather | 8 rounds, 20 s, leaderboard at the end |
| This or That | 12 rounds, 10 s, 2 s read time, leaderboard at the end |
| Two Truths and a Lie | 30 s per round, 180 s to write, 15 rounds when the built-in pack is played |
| Rapid Fire | 10 rounds, 20 s, leaderboard after each reveal |
| Who Am I? | 6 rounds, 45 s |
| Guess the Emoji | 10 rounds, 30 s |

## Points

| Points | Value | When |
|---|---|---|
| Correct | 100 | Right answer in Rapid Fire, Who Am I or Guess the Emoji |
| Lie spotted | 100 | Two Truths: you picked the lie |
| Taking part | 20 | Every poll vote; a wrong Two Truths guess; Two Truths authors |
| Challenge winner | 50 | Two Truths author who fooled at least half of the voters |
| Speed bonus | up to 50 | `round(50 × (1 − answer time ÷ round time))` |
| Clue bonus | 25 per clue | Who Am I: for each clue still hidden when you answered correctly |
| Creativity | 1–50 | Awarded by the host, once per player per round |

**No mode takes points away.** A wrong answer scores 0, or 20 where taking part counts.

These values are the defaults. The database also accepts a `scoring` object in the settings that overrides
each value within limits, for example `speed_bonus_max` from 0 to 200. With `speed_bonus` off, no speed points are given.

## Modes

### Would You Rather and This or That (poll)

1. Two options appear. Vote for one before time runs out. Votes are final.
2. With `live_results` on, everyone watches the split update live.
3. The reveal shows the percentages and the majority choice.
4. **Scoring:** 20 for taking part. Siding with the majority earns nothing extra. There are no right answers.

### Two Truths and a Lie (lie)

1. **Writing phase:** each player writes three statements (3–160 characters each) and marks the lie.
   Statements can be edited until the deadline (`submission_seconds`) or until the host closes submissions.
2. Each submission from a player still in the game becomes one round, in random order (at most 30).
   If nobody submitted, or `use_player_submissions` is off, the pack's built-in statements are used instead.
3. In each round, everyone except the author votes on which statement is the lie. The author's name and the
   lie stay hidden until the reveal. You can't vote on your own statements.
4. **Scoring:**
   - Spotting the lie: **100**
   - Wrong guess: **20**
   - Author: **20**, plus **50** if at least half of the voters were fooled (and at least one person voted)

### Rapid Fire (quiz)

1. A multiple-choice question appears. Pick one answer. You can't change it.
2. Whether you were right stays secret until the reveal, and then the answer and explanation are shown.
3. **Scoring:** **100** for a correct answer, plus a speed bonus of up to **50**. A wrong answer or no answer scores 0.
4. **Discussion rounds:** packs can include discussion prompts (for example, the Staffroom Icebreakers pack).
   They run for `discussion_seconds` and don't accept answers. Any reveal text appears at the reveal.
   No points are given.

### Who Am I? (clues)

1. Clues unlock one at a time, on the server clock. With 4 clues and a 40-second round, a new clue
   appears every 10 seconds.
2. Type your guess. You learn straight away whether it's right, and how many attempts you have left
   (`max_attempts`, default 3).
3. **Scoring:** **100** for a correct guess, plus **25** for each clue that was still hidden.
   Correct after 2 of 4 clues = 100 + 2 × 25 = 150. No speed bonus.

### Guess the Emoji (guess)

1. Decode the emoji phrase, for example a film, a show or an idiom.
2. Type your guess. You learn straight away whether it's right, within `max_attempts`.
3. **Scoring:** **100** for a correct guess, plus a speed bonus of up to **50**.

## Answer matching (Who Am I and Guess the Emoji)

- Case, punctuation and extra spaces are ignored. A leading "the", "a" or "an" is ignored.
- Spaces don't matter ("lionking" matches "Lion King").
- Each answer can list aliases, and any alias counts.
- Small typos are forgiven: 1 letter for answers of 5–9 characters, 2 letters for answers of 10 or more.
  Shorter answers must match exactly.

## Leaderboard

- Higher score ranks first. Equal scores share a rank and are listed in join order.
- Players see the leaderboard according to the `leaderboard` setting:
  - `always`
  - `after_reveal`: while a round is revealed
  - `end`: only when the game is over
- The setting also applies to `/leaderboard/<session id>` for anyone who isn't the host, such as a second screen that isn't signed in.
- The host's own screens always show the scores, whatever the setting.
- Everyone sees the final standings.
- In team games, the results include team totals.

## Awards

These are given at the end of a game when the mode produced the data for them.

| Award | For |
|---|---|
| ⚡ Speed Demon | Fastest correct answers |
| 🕵️ Lie Detector | Spotted the most lies |
| 🎭 Master of Deception | Fooled the room |
| 🦄 Free Spirit | Most often in the minority |
| 🫶 Crowd Whisperer | Most in sync with the group (needs at least 2 majority matches) |
| 🎨 Most Creative | Picked by the host with a creativity bonus |

## Fair play

- All deadlines use the server clock, with 1 second of grace for network delay.
- Each player gets one answer per round (guess modes allow up to `max_attempts`), even if they tap twice.
- Answer keys never reach players' devices before the reveal.
- The host can remove a player. Removed players can't answer, and they disappear from the leaderboard.
