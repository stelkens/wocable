# Wocable

Wocable is a small vocabulary trainer in the style of Wordle. You see a word (the *hint*), type its translation (the *answer*), and get colored feedback for every letter. Words move between learning boxes (Leitner system), so words you know well show up less often and words you struggle with show up more often.

It runs completely in the browser. There is no account and no server: your words and your progress are stored in your own browser (`localStorage`).

## Try it out

**https://stelkens.github.io/wocable/**

Open the link in any modern browser, on a PC or on a phone. No sign-up needed.

## Playing

- You get **3 tries** per word. Guessing is **case-sensitive**: `Haus` and `haus` are different answers.
- Letter colors: green = right letter in the right place, yellow = letter is in the word but elsewhere, gray = not in the word.
- After each word a result window shows the word pair and how the word moved between boxes.
- If all letters you typed are green but the word is longer, empty boxes at the end show that letters are still missing.

### The boxes

Every word is in one of the boxes 0 to 8.

| Box | Meaning |
| --- | --- |
| 0 | New word, not learned yet. Never asked in the normal game. |
| 1 to 8 | Word is in practice. The higher the box, the less often it is asked. |

How a word moves:

- Right in 1 try: **+2 boxes**
- Right in 2 or 3 tries: **+1 box**
- Wrong after 3 tries: **-2 boxes** (but never back to box 0)

Words in box 1 are asked most often, words in box 8 least often. The overview of all boxes is shown below the game.

## Adding words

Open **Add Vocabulary**, choose a topic, and paste your list, one word per line:

```
Haus ; house
Apfel ; apple
```

You can separate hint and answer with `;` or with a Tab (so you can paste from a spreadsheet).

- A **topic** groups words (for example "Body" or "Animals"). A topic holds **5 to 15 words**. If a topic is full, the rest stays in the text field so you can put it into another topic.
- The same pair (hint **and** answer) can only exist once (upper/lower case is ignored for this check). The same answer with a different hint is fine, so you can have `Hund ; dog` and `🐶 ; dog`. Emojis work as hints or answers.

Open **Show all words** to see everything, sort and search it, edit hints, answers and topics, and delete words. Reverse cards can be edited and deleted too.

## Learning new words

New words start in box 0. The button **New words** starts a session with up to 5 words of the next topic:

1. **Read out loud**: read each word pair.
2. **Connect the words**: click the hint, then its answer.
3. **Write the word**: type the word, with the letters shown as help.
4. **Final test**: like the normal game. Words you get right in at most 3 tries move to box 1. The others repeat stages 3 and 4.

The button is locked when there are no new words, or when box 1 already has **25 or more** words. Practice first, then add new ones.

## Overview (the map)

The **Overview** button opens the map. Every topic is a circle on a road:

- **Red** (locked): the topic above is not finished yet.
- **Green**: there are new words waiting. Click it and press **New words**.
- **Dark violet**: nothing new left in this topic.

The next circle opens when **all words of the topic above are at least in box 1**. Opened circles stay open. A small window shows you what happened when a new circle opens. Click a circle and the turtle walks there, or use the arrow keys to jump between circles and Enter to open one. The **Practice** button leads back to the game.

## Silver and gold

- A word that reaches **box 8** becomes **silver**. A **reverse card** (hint and answer swapped) is added to box 1.
- When the reverse card reaches box 8 as well, the word becomes **gold**.
- A word loses its silver and gold when it falls back into box 1. Gold is also lost when the reverse card falls into box 1.
- On the map the circle fills from the left with gold, then silver. Below the name you see how many words are silver and gold.
- Reverse cards do not count as topic words, but they count in the boxes. They are shown with a ↔ in the word list and are deleted together with their original word. A reverse card may have the same answer as another word (for example two words with the hint "Bank").
- A reverse card is made once, when the word becomes silver. If you delete a card by mistake, it does **not** come back by itself. While the word is still silver and in box 8, the word list shows a **Restore card** button; the card returns to the box it was in.

## Hall of Brain

With your first silver word, the **Hall of Brain** button appears under the title of **Show all words**. It shows the total number of silver and gold word pairs, then all silver pairs, then all gold pairs (a gold word is only listed under gold).

## Languages, writing direction and keyboard

The gear button (⚙️) in the top bar opens the **settings**. Choose the language of the hints and of the answers, and the writing direction (automatic by language, left to right, or right to left). Arabic, Hebrew, Persian, Urdu and some other languages are written right to left. One word list uses one pair of languages. The settings are saved in your browser and are part of the backup.

The **Keyboard** button next to Check shows an on-screen keyboard that follows the language of the answer (reverse cards swap the languages). It has Shift, Space and Backspace, and keys light up when you type on your real keyboard.

- Layouts: Arabic, Turkish, Vietnamese (with tone keys), German, English, and many other Latin-script languages with their special letters (for example Finnish). For other languages (for example Russian, Greek, Hebrew, Chinese, Japanese) the keyboard has only the emoji panel; use the keyboard of your device for letters. The 😀 key opens an emoji panel in every language. The settings window tells you if a keyboard exists for the chosen language.
- It is also used in **Add Vocabulary** (before the `;` of a line the hint language, after it the answer language) and while editing in **Show all words**.
- Show or hide it with the button. The choice is remembered. It is on by default on a PC and off on phones.
- Guessing stays strict: only the exact answer counts, including accents, tone marks and case.

## Backup and Saving

The data lives only in the browser you are using. If you clear your browser data, it is gone. Use **Backup** (small button at the top right):

- **Export** creates a text/file with all words, progress, map state and settings.
- Backups from older versions can still be imported.
- **Import** replaces everything with a backup. Use it to move to another device or browser.

Make a backup from time to time!

Every visitor has their own words and progress, stored in their own browser.

## Files

| File | Content |
| --- | --- |
| `index.html` | Page structure and all windows |
| `style.css` | Design |
| `script.js` | All game logic (boxes, topics, new-words session, map, silver and gold, backup) |
