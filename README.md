# Wocable

Wocable is a small vocabulary trainer in the style of Wordle. You see a word (the *hint*), type its translation (the *answer*), and get colored feedback for every letter. Words move between learning boxes (Leitner system), so words you know well show up less often and words you struggle with show up more often.

It runs completely in the browser. There is no account and no server: your words and your progress are stored in your own browser (`localStorage`).

## Playing

- You get **3 tries** per word. Guessing is **case-sensitive**: `Haus` and `haus` are different answers.
- Letter colors: green = right letter in the right place, yellow = letter is in the word but elsewhere, gray = not in the word.
- After each word a result window shows the word pair and how the word moved between boxes.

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
- Every answer can only exist once in the whole list (upper/lower case is ignored for this check).

Open **Show all words** to see everything, sort and search it, edit hints, answers and topics, and delete words.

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
- Reverse cards do not count as topic words, but they count in the boxes. They are shown with a ↔ in the word list and are deleted together with their original word.
- If the answer of a reverse card already exists (for example two words with the hint "Bank"), the card can not be added. Edit the hint of the word (for example "Bank (Geld)") and the card is added.

## Backup and Saving

The data lives only in the browser you are using. If you clear your browser data, it is gone. Use **Backup** (small button at the top right):

- **Export** creates a text/file with all words, progress and map state.
- **Import** replaces everything with a backup. Use it to move to another device or browser.

Make a backup from time to time!

Every visitor has their own words and progress, stored in their own browser.

## Files

| File | Content |
| --- | --- |
| `index.html` | Page structure and all windows |
| `style.css` | Design |
| `script.js` | All game logic (boxes, topics, new-words session, map, silver and gold, backup) |
