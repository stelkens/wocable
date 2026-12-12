let words = [
  {hint: "apfel", target: "apple"},
  {hint: "gehirn", target: "brain"},
  {hint: "traum", target: "dream"},
  {hint: "adler", target: "eagle"},
  {hint: "haus", target: "house"},
  {hint: "gut", target: "good"},
  {hint: "kopf", target: "head"},
  {hint: "welt", target: "world"},
  {hint: "pflanze", target: "plant"},
  {hint: "spass", target: "joy"}
];

const MAX_TRY = 3;
const NUM_BOXES = 8;
const SAVE_KEY = "wocable-progress";
const WORDS_KEY = "wocable-words";
const OLD_VOCAB_KEY = "wocable-vocab";
const BOX0_MIGRATION_KEY = "wocable-box0-migrated";
const TOPIC_MIN = 5;                       // a topic needs at least this many words
const TOPIC_MAX = 15;                      // and holds at most this many words
const DEFAULT_TOPIC = "Grundwortschatz";   // topic for words that have none yet
const BACKUP_VERSION = 1;                  // format number of the backup file
const TOUR_KEY = "wocable-tour-done";      // set when the tour was seen or skipped
// true when nothing was ever saved in this browser: the guided tour starts by itself then
const isFirstVisit = localStorage.getItem(WORDS_KEY) === null &&
  localStorage.getItem(SAVE_KEY) === null && localStorage.getItem(OLD_VOCAB_KEY) === null;
let count = 0;

let lastWord = null;
let pick, secret;
let locked = false;
let progress = loadProgress();

//load progress from old session
function loadProgress(){
  try {
    const text = localStorage.getItem(SAVE_KEY);
    return text ? JSON.parse(text) : {};
  } catch (err) {
    console.error("Load old saving failed:", err);
    return {};
  }
}

//save progress
function saveProgress(){
  localStorage.setItem(SAVE_KEY, JSON.stringify(progress));
}

//return the box of the word.
//Box 0 = new word that was never learned. Words without a saved entry are in box 0.
//Boxes 1-8 = words that are already practiced in the normal game.
function boxFrom(word){
  const target = progress[word.toLowerCase()];
  return target ? target.box : 0;
}

//Calculates new box of word according to amount of guesses
function changeBox(word, numGuesses, win){
  const key = word.toLowerCase();
  const oldBox = boxFrom(key);
  let newBox = oldBox;
  if (!win) {
    newBox -= 2;
  } else if (numGuesses === 1) {
    newBox += 2;
  } else if (numGuesses <= 3) {
    newBox++;
  }
  // a word never falls back into box 0; the lowest box after learning is box 1
  newBox = Math.max(1, Math.min(NUM_BOXES, newBox));
  // keep the other saved values of the word (silver / gold), only the box changes
  progress[key] = Object.assign({}, progress[key], { box: newBox });
  saveProgress();
  syncMedals();   // reaching box 8 or falling into box 1 can change the medal
  return { oldBox, newBox };
}

//weighting of the 8 boxes
const WEIGHTING = [20, 14, 10, 7, 5, 3, 2, 1];

function pickWord() {
  //only words in box 1-8 can be asked. Box 0 words are new and not learned yet
  const eligible = words.filter((w) => boxFrom(w.target) >= 1);

  //puts all eligible words in array but last word to prevent picking same word again
  let candidat = eligible.filter((w) => w.target !== lastWord);
  if (candidat.length === 0) candidat = eligible;

  //nothing to practice (e.g. all words are still in box 0)
  if (candidat.length === 0) return null;

  //sort words in candidat array according to their boxes
  const boxes = Array.from({ length: NUM_BOXES }, () => []);
  for (const w of candidat) {
    boxes[boxFrom(w.target) - 1].push(w);
  }

  //count sum of weight from all boxes with words
  let sum = 0;
  for (let i = 0; i < NUM_BOXES; i++){
    if (boxes[i].length > 0) sum += WEIGHTING[i];
  }

  //pick box according to weight
  let r = Math.random() * sum;
  for (let i = 0; i < NUM_BOXES; i++) {
    if (boxes[i].length === 0) continue;
    r -= WEIGHTING[i];
    if (r < 0) {
      const list = boxes[i];
      return list[Math.floor(Math.random() * list.length)];
    }
  }
}

//count words in boxes
function updateView(){
  syncMedals();   //medals and reverse cards first, so the counters below are complete
  //index = box number, so counts[0] is box 0 (new words)
  const counts = Array(NUM_BOXES + 1).fill(0);
  for (const w of words){
    counts[boxFrom(w.target)]++;
  }
  for (let i = 0; i <= NUM_BOXES; i++){
    document.querySelector(`#box-${i} b`).textContent = counts[i];
  }
  renderMap();         //progress may have unlocked a new path
  checkBox1Room();
  updateNewStatus();   //the "New words" button depends on how many words are in box 0 and box 1
}

//build box overview
function buildView(){
  const elem = document.querySelector("#boxView");
  elem.innerHTML = "";
  //starts at box 0 (new words) and ends at the last box
  for (let i = 0; i <= NUM_BOXES; i++){
    elem.innerHTML += `<div class="boxes" id="box-${i}">Box ${i}: <b>0</b></div>`;
  }
}

//preparation for a new game
function newGame(){
  pick = pickWord();

  //no word in box 1-8: nothing to ask. Lock the game and tell the user
  if (!pick) {
    secret = null;
    locked = true;
    count = 0;
    document.querySelector("#hint").textContent = "No words to practice yet.";
    document.querySelector("#board").innerHTML = "";
    document.querySelector("#msg").textContent = "New words are in box 0 and have to be learned first.";
    document.querySelector("#guess").value = "";
    return;
  }

  lastWord = pick.target;
  secret = pick.target;
  locked = false;
  count = 0;

  document.querySelector("#hint").textContent = "Translate: " + pick.hint;
  document.querySelector("#board").innerHTML = "";
  document.querySelector("#msg").textContent = "";
  document.querySelector("#guess").value = "";
  document.querySelector("#guess").focus();
}

// Shows the result window after a word: colored title, the word pair in big letters,
// and the box change as two chips with an arrow in between.
function endOfGame(titel, oldBox, newBox, win) {
  locked = true;
  const dialog = document.querySelector("#correct");
  dialog.classList.toggle("win", win);    // the title bar is green after a win,
  dialog.classList.toggle("lose", !win);  // and red after a miss (see style.css)
  document.querySelector("#correct-title").textContent = titel;

  // word pair "hint - answer". Everything is added as text, so no HTML can sneak in
  const pair = document.querySelector("#correct-text");
  pair.innerHTML = "";
  const hintEl = document.createElement("span");
  hintEl.className = "pair-hint";
  hintEl.textContent = pick.hint;
  const dash = document.createElement("span");
  dash.className = "pair-dash";
  dash.textContent = " - ";
  const targetEl = document.createElement("span");
  targetEl.className = "pair-target";
  targetEl.textContent = secret;
  pair.append(hintEl, dash, targetEl);

  // box change: [Box 2] -> [Box 4]. The arrow is green when the word moved up, red when it moved down
  const direction = newBox > oldBox ? "up" : newBox < oldBox ? "down" : "same";
  const boxLine = document.querySelector("#correct-box");
  boxLine.innerHTML = "";
  const makeChip = (n) => {
    const chip = document.createElement("span");
    chip.className = "chip";
    chip.textContent = "Box " + n;
    return chip;
  };
  const arrow = document.createElement("span");
  arrow.className = "arrow " + direction;
  arrow.textContent = "→";
  boxLine.append(makeChip(oldBox), arrow, makeChip(newBox));

  document.querySelector("#correct-note").textContent =
    direction === "up" ? "Moved up!" : direction === "down" ? "Moved down" : "Stays in this box";

  dialog.showModal();
}

// Compares a guess with the secret word and returns one status per letter:
// "correct" = right letter at the right place
// "present" = letter is in the word but at another place
// "absent"  = letter is not in the word (or all its copies are already used)
// Shared by the normal game and by stage 3 and 4 of the new words session.
function scoreGuess(guess, secret) {
  const n = guess.length;
  const result = Array(n).fill("absent");
  const left = secret.split("");

  // Checks for correct letters
  for (let i = 0; i < n; i++){
    if (guess[i] === secret[i]) {
      result[i] = "correct";
      left[i] = null;
    }
  }

  // Checks for letters in word but wrong position
  for (let i = 0; i < n; i++){
    if (guess[i] === secret[i]) continue;

    const j = left.indexOf(guess[i]);
    if (j !== -1) {
      result[i] = "present";
      left[j] = null;
    }
  }
  return result;
}

// Adds one row of colored letters (spans with the class correct/present/absent)
// to a board element. The letters are inserted as text, so no HTML can sneak in.
function addBoardRow(boardEl, guess, result) {
  const p = document.createElement("p");
  for (let i = 0; i < guess.length; i++) {
    const span = document.createElement("span");
    span.className = result[i];
    span.textContent = guess[i];
    p.appendChild(span);
  }
  boardEl.appendChild(p);
}

function guessing() {
  if (locked) return;
  const input = document.querySelector("#guess");
  // only the target is compared, exactly as written in the word list
  const guess = input.value.trim();

  if (guess.length === 0) {
    document.querySelector("#msg").textContent = "Enter a word";
    return;
  }

  const result = scoreGuess(guess, secret);
  addBoardRow(document.querySelector("#board"), guess, result);

  count++;
  input.value = "";
  input.focus();

  // right word or out of tries: show window with both words and button for next game
  if (guess === secret || count >= MAX_TRY) {
    const win = guess === secret;
    const { oldBox, newBox } = changeBox(secret, count, win);
    updateView();
    endOfGame(win ? "That was correct!" : "For next time. It's:", oldBox, newBox, win);
  }
}

//run with click
document.querySelector("#go").onclick = guessing;

//run with Enter
document.querySelector("#guess").addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    // prevent closing correct window with same enter
    event.preventDefault();
    guessing();
  }
});

//new Game with click
document.querySelector("#correct").addEventListener("close", newGame);

//---------- vocabulary input ----------
// This whole section lets the user paste new words into a dialog.
// The words are added to the existing list and saved in the browser (localStorage).

// Turns pasted text into a list of {hint, target} objects.
// Expected format: one pair per line, separated by a semicolon or a tab.
// Example lines: "Fuss;foot"  or  "Fuss<Tab>foot"
function parseVocab(text) {
  const result = [];
  for (const line of text.split("\n")) {
    // split at every tab or semicolon, trim spaces and drop empty pieces,
    // so a messy line like "a<Tab>;<Tab>b" still gives ["a", "b"]
    const parts = line.split(/[\t;]/).map((s) => s.trim()).filter(Boolean);
    // a line needs at least 2 pieces (hint + target), otherwise it is skipped
    if (parts.length >= 2) {
      result.push({ hint: parts[0], target: parts[1] });   // extra columns are ignored
    }
  }
  return result;
}

// Removes stray semicolons and spaces at the start/end of hint and target.
// Returns null if hint or target is empty afterwards.
// Used when loading, to repair entries saved by an older, buggy parser.
function cleanWord(w) {
  if (!w) return null;
  const strip = (s) => String(s || "").replace(/^[\s;]+|[\s;]+$/g, "");
  const hint = strip(w.hint);
  const target = strip(w.target);
  const topic = strip(w.topic).replace(/\s+/g, " ");   // may be empty for old words
  if (!hint || !target) return null;
  const out = topic ? { hint, target, topic } : { hint, target };
  // reverse cards (made automatically for silver words) keep a link to their original word
  if (w.rev === true && w.of) {
    out.rev = true;
    out.of = String(w.of).toLowerCase();
  }
  return out;
}

// Saves the complete word list as JSON in the browser, so it survives a page reload.
function saveWords() {
  localStorage.setItem(WORDS_KEY, JSON.stringify(words));
}

// Loads the saved word list at startup.
// If nothing was saved yet, the default list at the top of this file stays active.
function loadWords() {
  try {
    const text = localStorage.getItem(WORDS_KEY);
    if (text) {
      const list = JSON.parse(text);
      if (Array.isArray(list)) {
        // repair old entries and remove invalid ones
        const cleaned = list.map(cleanWord).filter(Boolean);
        if (cleaned.length) {
          words = cleaned;
          saveWords();   // store the repaired list
        }
      }
      return;
    }
    // One-time migration: an older version stored the raw pasted text
    // under another key. Convert it to the new format and remove the old entry.
    const old = localStorage.getItem(OLD_VOCAB_KEY);
    if (old) {
      const parsed = parseVocab(old);
      if (parsed.length) {
        words = parsed;
        saveWords();
      }
      localStorage.removeItem(OLD_VOCAB_KEY);
    }
  } catch (err) {
    console.error("Load words failed:", err);
  }
}

// ----- topics -----
// Every word belongs to one topic (a group like "Body1"). The map will later use topics as waypoints.
// A topic is just a name stored on the words. Names are compared without upper/lower case.

// All topic names in the order they first appear in the word list.
function topicNames() {
  const seen = new Set();
  const names = [];
  for (const w of words) {
    if (w.rev) continue;   // reverse cards are not part of a topic
    const key = w.topic.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      names.push(w.topic);
    }
  }
  return names;
}

// All words of one topic (name compared without upper/lower case).
function wordsInTopic(name) {
  const key = name.toLowerCase();
  return words.filter((w) => !w.rev && w.topic.toLowerCase() === key);   // reverse cards do not count
}

// Map from lower-case topic name to its spelling, so "body1" can be matched to the existing "Body1".
function topicSpelling() {
  return new Map(topicNames().map((n) => [n.toLowerCase(), n]));
}

// Cleans a typed topic name (extra spaces removed) and returns the spelling that already exists,
// if there is one. New names are added to the map, so the next call in the same batch agrees.
// Returns "" for an empty name.
function canonicalTopic(raw, spelling) {
  const t = String(raw || "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  const key = t.toLowerCase();
  if (!spelling.has(key)) spelling.set(key, t);
  return spelling.get(key);
}

// Gives every word without a topic one. Old words are split into groups of TOPIC_MAX:
// "Grundwortschatz", "Grundwortschatz 2", ... in the order of the list.
function ensureTopics() {
  const missing = words.filter((w) => !w.topic);
  if (missing.length === 0) return;
  missing.forEach((w, i) => {
    const n = Math.floor(i / TOPIC_MAX);
    w.topic = n === 0 ? DEFAULT_TOPIC : DEFAULT_TOPIC + " " + (n + 1);
  });
  saveWords();
}

// Text about topics that have too few words, or "" if everything is fine.
function topicWarning() {
  const small = topicNames()
    .map((n) => [n, wordsInTopic(n).length])
    .filter(([, c]) => c < TOPIC_MIN);
  if (small.length === 0) return "";
  return "Topics with fewer than " + TOPIC_MIN + " words: " +
    small.map(([n, c]) => n + " (" + c + ")").join(", ") + ".";
}

// Fills the suggestion list of all topic fields (the <datalist id="topic-list">).
function updateTopicList() {
  const list = document.querySelector("#topic-list");
  if (!list) return;
  list.innerHTML = "";
  for (const n of topicNames()) {
    const option = document.createElement("option");
    option.value = n;
    list.appendChild(option);
  }
}

let lastAddTopic = null;   // topic used for the last "Add words", suggested next time

// Click on "Add words": clear the text field and the message, then open the dialog.
document.querySelector("#open-vocab").addEventListener("click", (e) => {
  e.preventDefault();   // harmless for a button, keeps old links working
  document.querySelector("#vocab-text").value = "";
  document.querySelector("#vocab-msg").textContent = "";
  updateTopicList();
  // suggest the topic of the last add, or the topic of the newest word
  document.querySelector("#vocab-topic").value =
    lastAddTopic || (words.length ? words[words.length - 1].topic : DEFAULT_TOPIC);
  document.querySelector("#vocab-dialog").showModal();
});

// Click on "Close": close the dialog without changing anything.
document.querySelector("#vocab-cancel").addEventListener("click", () => {
  document.querySelector("#vocab-dialog").close();
});

// Click on "Add": parse the text and add the new words to the chosen topic.
// - Words that already exist (in any topic) are skipped, so their boxes are never reset.
// - A topic holds at most TOPIC_MAX words. Words that do not fit stay in the text field,
//   so they can be added to another topic right away.
document.querySelector("#vocab-save").addEventListener("click", () => {
  const msg = document.querySelector("#vocab-msg");
  const topic = canonicalTopic(document.querySelector("#vocab-topic").value, topicSpelling());
  if (!topic) {
    msg.textContent = "Please enter a topic.";
    return;
  }
  const parsed = parseVocab(document.querySelector("#vocab-text").value);
  if (!parsed.length) {
    msg.textContent = "No valid lines found.";
    return;
  }

  // set of all targets we already have (lower case, so "House" and "house" count as the same word)
  const known = new Set(words.map((w) => w.target.toLowerCase()));
  const room = TOPIC_MAX - wordsInTopic(topic).length;   // free places left in this topic
  const fresh = [];     // words that are added now
  const leftover = [];  // new words that do not fit into the topic
  let skipped = 0;      // words that already exist
  for (const w of parsed) {
    const key = w.target.toLowerCase();
    if (known.has(key)) {
      skipped++;
      continue;
    }
    known.add(key);   // also catches duplicates inside the pasted text itself
    if (fresh.length >= room) leftover.push(w);
    else fresh.push({ hint: w.hint, target: w.target, topic });
  }

  // only touch the stored list if something was actually added
  if (fresh.length > 0) {
    words.push(...fresh);
    saveWords();
  }
  lastAddTopic = topic;
  document.querySelector("#vocab-topic").value = topic;   // shows the spelling that is really used
  // empty the field, but keep the words that did not fit
  document.querySelector("#vocab-text").value = leftover.map((w) => w.hint + ";" + w.target).join("\n");

  const n = wordsInTopic(topic).length;
  const parts = [fresh.length + ' added to "' + topic + '" (box 0)'];
  if (skipped) parts.push(skipped + " already in the list");
  if (leftover.length) {
    parts.push(leftover.length + " did not fit (a topic holds max " + TOPIC_MAX +
      " words). They stay in the field: choose another topic and click Add again");
  }
  msg.textContent = parts.join(", ") + '. "' + topic + '" now has ' + n + "/" + TOPIC_MAX +
    " words" + (n < TOPIC_MIN ? " (at least " + TOPIC_MIN + " needed)" : "") + ".";
  updateTopicList();
  updateView();   // refresh the box counters on the side
});

//---------- word list: view, sort, edit, delete ----------
// The "All words" dialog has three modes:
//   "view"   - read-only table (hint, answer, box). Can be sorted and searched.
//   "delete" - a checkbox in front of each word; one button deletes all ticked words.
//   "edit"   - hint and answer become input fields; one "Save all" button stores all changes.

const listDialog = document.querySelector("#list-dialog");
let listMode = "view";     // current mode of the dialog
let listChanged = false;   // true if words were edited/deleted while the dialog was open
const selected = new Set();   // words that are ticked in delete mode
let shownWords = [];       // words currently visible in the table (after search + sort)
let rowChecks = [];        // delete mode: [{w, box}] one checkbox per visible row
let selectAllBox = null;   // delete mode: the "select all" checkbox in the table header
let editRows = [];         // edit mode: [{w, hintInput, targetInput}] one entry per visible row

// Shows a short status message inside the list dialog.
function listMessage(text) {
  document.querySelector("#list-msg").textContent = text;
}

// Returns the words that should be shown: filtered by the search field and sorted
// by the selected sort option. filter() creates a copy, so the real "words" order is untouched.
function visibleWords() {
  const q = document.querySelector("#list-search").value.trim().toLowerCase();
  const sort = document.querySelector("#list-sort").value;
  const list = words.filter((w) =>
    !q || w.hint.toLowerCase().includes(q) || w.target.toLowerCase().includes(q) ||
    w.topic.toLowerCase().includes(q));

  // alphabetical comparison that ignores upper/lower case and handles umlauts
  const alpha = (a, b) => a.localeCompare(b, undefined, { sensitivity: "base" });

  list.sort((a, b) => {
    if (sort === "hint") return alpha(a.hint, b.hint);
    if (sort === "target") return alpha(a.target, b.target);
    if (sort === "topic") return alpha(a.topic, b.topic) || alpha(a.hint, b.hint);
    const diff = boxFrom(a.target) - boxFrom(b.target);   // sort by box number
    // words in the same box are ordered alphabetically by their answer
    return (sort === "box-desc" ? -diff : diff) || alpha(a.target, b.target);
  });
  return list;
}

// Small helper: adds one table cell (th or td) to a row.
// A string becomes plain text, an element (input, checkbox...) is inserted as it is.
function addCell(tr, content, tag) {
  const cell = document.createElement(tag || "td");
  if (typeof content === "string") cell.textContent = content;
  else if (content) cell.appendChild(content);
  tr.appendChild(cell);
}

// Rebuilds the whole table for the current mode.
// Called when the dialog opens, when the mode changes and when sorting/searching changes.
function renderList() {
  shownWords = visibleWords();
  updateTopicList();   // suggestions for the topic fields of the edit mode
  rowChecks = [];
  editRows = [];
  selectAllBox = null;

  document.querySelector("#list-title").textContent =
    shownWords.length === words.length
      ? "All words (" + words.length + ")"
      : "All words (" + shownWords.length + " of " + words.length + ")";

  const table = document.querySelector("#list-table");
  table.innerHTML = "";

  // header row. In delete mode the first column holds the "select all" checkbox
  const head = document.createElement("tr");
  if (listMode === "delete") {
    selectAllBox = document.createElement("input");
    selectAllBox.type = "checkbox";
    selectAllBox.title = "Select all";
    selectAllBox.onchange = () => {
      // tick or untick every word that is currently visible
      for (const w of shownWords) {
        if (w.rev) continue;   // reverse cards are deleted together with their original
        if (selectAllBox.checked) selected.add(w);
        else selected.delete(w);
      }
      syncDeleteUI();
    };
    addCell(head, selectAllBox, "th");
  }
  addCell(head, "Hint", "th");
  addCell(head, "Answer", "th");
  addCell(head, "Topic", "th");
  addCell(head, "Box", "th");
  table.appendChild(head);

  // one row per visible word
  for (const w of shownWords) {
    const tr = document.createElement("tr");

    if (listMode === "delete" && w.rev) {
      addCell(tr, "");   // no checkbox for reverse cards
    } else if (listMode === "delete") {
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = selected.has(w);
      box.onchange = () => {
        if (box.checked) selected.add(w);
        else selected.delete(w);
        syncDeleteUI();
      };
      rowChecks.push({ w, box });
      addCell(tr, box);
    }

    if (w.rev) {
      // reverse card: shown with the ↔ sign, never editable
      addCell(tr, "\u2194 " + w.hint);
      addCell(tr, w.target);
      addCell(tr, w.topic);
    } else if (listMode === "edit") {
      // editable fields; their values are only read when "Save all" is clicked
      const hintInput = document.createElement("input");
      hintInput.value = w.hint;
      const targetInput = document.createElement("input");
      targetInput.value = w.target;
      const topicInput = document.createElement("input");
      topicInput.value = w.topic;
      topicInput.setAttribute("list", "topic-list");   // suggests the existing topics
      editRows.push({ w, hintInput, targetInput, topicInput });
      addCell(tr, hintInput);
      addCell(tr, targetInput);
      addCell(tr, topicInput);
    } else {
      addCell(tr, w.hint);
      addCell(tr, w.target);
      addCell(tr, w.topic);
    }

    // the box is display only; it changes by playing the game
    addCell(tr, String(boxFrom(w.target)));   // just the number; the column header says "Box"
    table.appendChild(tr);
  }

  syncDeleteUI();
}

// Delete mode: keeps checkboxes and the button label in sync with the "selected" set.
// Only updates existing elements (no rebuild), so the scroll position stays.
function syncDeleteUI() {
  for (const r of rowChecks) r.box.checked = selected.has(r.w);
  if (selectAllBox) {
    selectAllBox.checked = shownWords.length > 0 && shownWords.every((w) => selected.has(w));
  }
  document.querySelector("#list-delete-confirm").textContent =
    "Delete selected (" + selected.size + ")";
}

// Switches the dialog to "view", "delete" or "edit":
// shows only the buttons that belong to that mode and rebuilds the table.
function setMode(mode) {
  listMode = mode;
  selected.clear();

  const show = (id, visible) => { document.querySelector(id).hidden = !visible; };
  show("#list-edit", mode === "view");
  show("#list-delete", mode === "view");
  show("#list-close", mode === "view");
  show("#list-delete-confirm", mode === "delete");
  show("#list-save", mode === "edit");
  show("#list-cancel", mode !== "view");

  // Search is locked outside view mode so the user always sees every row
  // that a delete or save would affect. Sorting is locked in edit mode,
  // otherwise rows would jump around while typing.
  document.querySelector("#list-search").disabled = mode !== "view";
  document.querySelector("#list-sort").disabled = mode === "edit";

  renderList();
}

// Deletes all ticked words (after one confirmation) together with their saved boxes.
function deleteSelected() {
  const n = selected.size;
  if (n === 0) {
    listMessage("Nothing selected.");
    return;
  }
  // the game needs at least one word to pick from
  if (n >= words.filter((w) => !w.rev).length) {
    listMessage("At least one word must remain. Untick one word and try again.");
    return;
  }
  if (!confirm("Delete " + n + " word(s)?")) return;

  // a deleted word takes its reverse card with it
  for (const w of [...selected]) {
    const cp = copyOf(w);
    if (cp) selected.add(cp);
  }
  for (const w of selected) {
    delete progress[w.target.toLowerCase()];   // forget its box; a re-added word starts in box 1 again
  }
  words = words.filter((w) => !selected.has(w));   // keep only the words that were not ticked
  saveProgress();
  saveWords();
  listChanged = true;
  updateView();   // refresh the box counters on the side
  setMode("view");
  listMessage(("Deleted " + n + " word(s). " + topicWarning()).trim());
}

// Saves all edits of the edit mode at once.
// Step 1 checks everything. If anything is wrong, nothing is saved.
// Step 2 applies all changes together.
function saveAll() {
  // remove red marks from a previous attempt
  for (const r of editRows) {
    r.hintInput.style.outline = "";
    r.targetInput.style.outline = "";
    r.topicInput.style.outline = "";
  }

  // --- step 1: validate ---
  const newHint = new Map();     // word object -> hint after saving
  const newTarget = new Map();   // word object -> answer after saving
  const newTopic = new Map();    // word object -> topic after saving
  const spelling = topicSpelling();   // so "body1" becomes "Body1" if that topic already exists
  for (const r of editRows) {
    const hint = r.hintInput.value.trim();
    const target = r.targetInput.value.trim();
    const topic = canonicalTopic(r.topicInput.value, spelling);
    if (!hint || !target || !topic) {
      (!hint ? r.hintInput : !target ? r.targetInput : r.topicInput).style.outline = "2px solid red";
      listMessage("Hint, answer and topic must not be empty.");
      return;
    }
    newHint.set(r.w, hint);
    newTarget.set(r.w, target);
    newTopic.set(r.w, topic);
  }

  // answers must stay unique across the WHOLE list (also against words that are not shown)
  const seen = new Map();   // lower-case answer -> word that uses it
  for (const w of words) {
    const target = newTarget.get(w) || w.target;
    const key = target.toLowerCase();
    if (seen.has(key)) {
      // mark the edited row involved in the clash
      const row = editRows.find((r) => r.w === w) || editRows.find((r) => r.w === seen.get(key));
      if (row) row.targetInput.style.outline = "2px solid red";
      listMessage("Duplicate answer: " + target);
      return;
    }
    seen.set(key, w);
  }

  // no topic may end up with more than TOPIC_MAX words
  const topicCount = new Map();   // lower-case topic -> number of words after saving
  for (const w of words) {
    if (w.rev) continue;   // reverse cards do not count for the topic limit
    const t = (newTopic.get(w) || w.topic).toLowerCase();
    topicCount.set(t, (topicCount.get(t) || 0) + 1);
  }
  for (const [t, n] of topicCount) {
    if (n > TOPIC_MAX) {
      for (const r of editRows) {
        if (newTopic.get(r.w).toLowerCase() === t) r.topicInput.style.outline = "2px solid red";
      }
      listMessage('Topic "' + (spelling.get(t) || t) + '" would have ' + n + " words (max " + TOPIC_MAX + ").");
      return;
    }
  }

  // --- step 2: apply ---
  // rows where hint, answer or topic really changed (case differences count as a change)
  const changed = editRows.filter((r) =>
    newHint.get(r.w) !== r.w.hint || newTarget.get(r.w) !== r.w.target ||
    newTopic.get(r.w) !== r.w.topic);
  if (changed.length === 0) {
    setMode("view");
    listMessage("No changes.");
    return;
  }

  // Words whose answer was renamed keep their box. Progress is stored under the
  // lower-case answer, so the box has to move to the new key.
  // Done in two passes (collect + delete, then assign) so swaps like A->B and B->A also work.
  const renamed = changed.filter((r) =>
    newTarget.get(r.w).toLowerCase() !== r.w.target.toLowerCase());
  const savedBoxes = renamed.map((r) => progress[r.w.target.toLowerCase()]);
  renamed.forEach((r) => delete progress[r.w.target.toLowerCase()]);
  renamed.forEach((r, i) => {
    const key = newTarget.get(r.w).toLowerCase();
    if (savedBoxes[i]) progress[key] = savedBoxes[i];
    else delete progress[key];   // word was in box 0 (no entry): don't inherit an old entry
  });

  // reverse cards follow their original when its answer is renamed (collected first, so swaps work)
  const links = changed.map((r) => [r.w, copyOf(r.w)]);
  for (const r of changed) {
    // keep the "last word" check working after a rename
    if (lastWord === r.w.target) lastWord = newTarget.get(r.w);
    r.w.hint = newHint.get(r.w);
    r.w.target = newTarget.get(r.w);
    r.w.topic = newTopic.get(r.w);
  }
  for (const [orig, cp] of links) {
    if (cp) cp.of = orig.target.toLowerCase();
  }

  saveProgress();
  saveWords();
  listChanged = true;
  updateView();
  setMode("view");
  listMessage(("Saved " + changed.length + " change(s). " + topicWarning()).trim());
}

// Click on "All words": reset search, show the read-only view and open the dialog.
document.querySelector("#open-list").addEventListener("click", (e) => {
  e.preventDefault();
  listChanged = false;
  document.querySelector("#list-search").value = "";
  setMode("view");
  listMessage(topicWarning());   // e.g. a topic that has fewer than 5 words
  listDialog.showModal();
});

// Buttons of the three modes
document.querySelector("#list-edit").addEventListener("click", () => { setMode("edit"); listMessage(""); });
document.querySelector("#list-delete").addEventListener("click", () => { setMode("delete"); listMessage(""); });
document.querySelector("#list-cancel").addEventListener("click", () => { setMode("view"); listMessage(""); });   // discards unsaved edits / ticks
document.querySelector("#list-delete-confirm").addEventListener("click", deleteSelected);
document.querySelector("#list-save").addEventListener("click", saveAll);
document.querySelector("#list-close").addEventListener("click", () => listDialog.close());

// Changing the sort option or typing in the search field rebuilds the table
document.querySelector("#list-sort").addEventListener("change", renderList);
document.querySelector("#list-search").addEventListener("input", renderList);

// Runs whenever the list dialog closes (button or Escape key).
// If words were changed, start a fresh round so the current word is guaranteed to still exist.
listDialog.addEventListener("close", () => {
  if (listChanged) {
    listChanged = false;
    newGame();
  }
});

//---------- new words session ----------
// The "New words" button starts a learning session with a few words from box 0.
// Stage 1: read out loud   Stage 2: connect the words
// Stage 3: write the word  Stage 4: final test (the normal game)

const NEW_SESSION_SIZE = 5;   // how many new words are learned per session
const BOX1_LIMIT = 25;        // the button is locked when box 1 already has this many words
const STAGE_NAMES = ["", "Read out loud", "Connect the words", "Write the word", "Final test"];

const newDialog = document.querySelector("#new-dialog");
let session = null;   // {topic, words, stage 1-4, index (stage 1), pending/queue (stage 3-4)}

// The hint is the most important word, so it is always the biggest text and bold.
function hintElement(text) {
  const el = document.createElement("div");
  el.textContent = text;   // text only, so no HTML can sneak in
  el.style.fontSize = "2.6em";
  el.style.fontWeight = "bold";
  el.style.margin = "0.3em 0";
  return el;
}

// Returns a shuffled copy of a list (Fisher-Yates). The original list is not changed.
function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// How many words are currently in the given box.
function countInBox(n) {
  return words.filter((w) => boxFrom(w.target) === n).length;
}

// Decides if a session may start. Returns {ok: true/false, text: message for the user}.
function newWordsAvailability() {
  const fresh = countInBox(0);
  const box1 = countInBox(1);
  if (fresh === 0) {
    return { ok: false, text: "No new words yet. Add some with \"Add Vocabulary\"." };
  }
  if (box1 >= BOX1_LIMIT) {
    return { ok: false, text: "Box 1 has " + box1 + " words. Practice those first (needs fewer than " + BOX1_LIMIT + ")." };
  }
  return { ok: true, text: fresh + " new words waiting." };
}

// Updates the "New words" button and its bubble. Called at the end of updateView(), so it is always up to date.
// - The number in brackets is the amount of words in box 0.
// - The button looks dimmed ("locked") when no session can start.
// - The bubble text (shown on hover, see style.css) says why it is locked, or which topic is next.
function updateNewStatus() {
  const a = newWordsAvailability();
  const button = document.querySelector("#open-new");
  button.textContent = "New words (" + countInBox(0) + ")";
  button.classList.toggle("locked", !a.ok);
  document.querySelector("#new-status").textContent =
    a.ok ? 'Next topic: "' + nextNewTopic() + '"' : a.text;
}

// Shows the bubble for a few seconds. Needed on touch screens, where there is no hover.
let tipTimer = null;
function flashTip() {
  const tip = document.querySelector("#new-status");
  tip.classList.add("show");
  clearTimeout(tipTimer);
  tipTimer = setTimeout(() => tip.classList.remove("show"), 4000);
}

// The topic for the next session: the first topic that still has words in box 0.
function nextNewTopic() {
  return topicNames().find((n) => wordsInTopic(n).some((w) => boxFrom(w.target) === 0)) || null;
}

// Takes the next words of the given topic from box 0 in the order they were added (max NEW_SESSION_SIZE).
// A word is skipped if another chosen word has the same hint,
// because that would make "connect the words" ambiguous.
function pickSessionWords(topic) {
  const chosen = [];
  const hints = new Set();
  for (const w of words) {
    if (w.rev || w.topic !== topic || boxFrom(w.target) !== 0) continue;
    const h = w.hint.toLowerCase();
    if (hints.has(h)) continue;
    hints.add(h);
    chosen.push(w);
    if (chosen.length === NEW_SESSION_SIZE) break;
  }
  return chosen;
}

// Starts a "new words" session for one topic (used by the top bar button and by the map).
function startNewWords(topic) {
  session = { topic, words: pickSessionWords(topic), stage: 1, index: 0 };
  newDialog.classList.remove("finished");
  newDialog.showModal();
  renderStage();
}

// Click on "New words": start a session if allowed, otherwise show the reason in the bubble.
document.querySelector("#open-new").addEventListener("click", (e) => {
  e.preventDefault();
  const a = newWordsAvailability();
  if (!a.ok) {
    flashTip();   // tell the user why it is locked
    return;
  }
  startNewWords(nextNewTopic());
});

// Draws the current stage into the dialog. Called at the start and after every step.
function renderStage() {
  const content = document.querySelector("#new-content");
  content.innerHTML = "";
  document.querySelector("#new-msg").textContent = "";
  document.querySelector("#new-progress").textContent = "";
  document.querySelector("#new-title").textContent =
    session.topic + " · Stage " + session.stage + "/4: " + STAGE_NAMES[session.stage];

  const next = document.querySelector("#new-next");
  next.hidden = false;
  next.textContent = "Next";
  document.querySelector("#new-stop").textContent = "Stop";

  if (session.stage === 1) renderReadAloud(content, next);
  else if (session.stage === 2) renderConnect(content, next);
  else renderWrite(content, next);   // stage 3 and 4 look similar

  // Next has the focus, so Enter goes on (and not to "Stop", which would close the window).
  // Stage 3 and 4 focus their input field themselves.
  if (session.stage === 1) next.focus();
}

// Stage 1: shows one word after the other with its translation.
// The user reads both out loud and clicks "Next".
function renderReadAloud(content, next) {
  const w = session.words[session.index];
  const last = session.index === session.words.length - 1;
  document.querySelector("#new-progress").textContent =
    "Word " + (session.index + 1) + " of " + session.words.length;

  const prompt = document.createElement("p");
  prompt.textContent = "Say both words out loud:";
  // hint: biggest and bold. answer: second biggest, below it
  const answer = document.createElement("div");
  answer.style.fontSize = "1.8em";
  answer.textContent = w.target;   // textContent (not innerHTML), so special characters can never break the page
  content.appendChild(prompt);
  content.appendChild(hintElement(w.hint));
  content.appendChild(answer);

  // the last word leads to the next exercise
  next.textContent = last ? "Next exercise" : "Next";
}

// Stage 2: hints on the left, answers on the right, both in random order.
// Click one word on each side. A correct pair flashes green and is then greyed out,
// a wrong pair is shown in red for a moment and then the marks disappear.
// When all pairs are found, the next exercise starts automatically.
function renderConnect(content, next) {
  next.hidden = true;   // not needed here: the next exercise starts automatically

  const n = session.words.length;
  const progressEl = document.querySelector("#new-progress");
  let matched = 0;
  let selLeft = null;    // currently marked word on the left side
  let selRight = null;   // currently marked word on the right side
  let busy = false;      // true while a wrong pair is shown in red (clicks are ignored)
  progressEl.textContent = "0 of " + n + " matched";

  const items = [];   // every button: {w: word object, side, el: button, done: true if matched}

  // sets the look of a button: "normal", "selected", "wrong" (red),
  // "right" (green flash after a correct pair) or "done" (greyed out)
  function paint(b, state) {
    b.el.style.background =
      state === "selected" ? "#cfe3ff" :
      state === "wrong" ? "#ffb3b3" :
      state === "right" ? "#b6f0b6" :
      state === "done" ? "#ddd" : "";
    b.el.style.opacity = state === "done" ? "0.45" : "";
    b.el.disabled = state === "done";   // a button is only disabled once it is greyed out
  }

  // builds one column of buttons
  function column(list, side) {
    const col = document.createElement("div");
    for (const w of list) {
      const el = document.createElement("button");
      el.textContent = side === "left" ? w.hint : w.target;
      el.style.display = "block";
      el.style.width = "100%";
      el.style.margin = "8px 0";
      el.style.padding = "16px 10px";
      el.style.fontSize = "1.5em";
      const b = { w, side, el, done: false };
      el.onclick = () => pressed(b);
      items.push(b);
      col.appendChild(el);
    }
    return col;
  }

  function pressed(b) {
    if (busy || b.done) return;
    // clicking a marked word again removes the mark; otherwise it replaces the mark on that side
    if (b.side === "left") selLeft = selLeft === b ? null : b;
    else selRight = selRight === b ? null : b;
    for (const x of items) {
      if (!x.done) paint(x, x === selLeft || x === selRight ? "selected" : "normal");
    }
    if (selLeft && selRight) checkPair();
  }

  // both sides are marked: is it the same word?
  function checkPair() {
    const pair = [selLeft, selRight];
    if (selLeft.w === selRight.w) {
      // correct pair: flash green and block further clicks on it
      for (const x of pair) { x.done = true; paint(x, "right"); }
      selLeft = null;
      selRight = null;
      matched++;
      progressEl.textContent = matched + " of " + n + " matched";
      // after the green flash the pair is greyed out
      setTimeout(() => { for (const x of pair) paint(x, "done"); }, 500);

      if (matched === n) {
        document.querySelector("#new-msg").textContent = "All words matched!";
        // go on to the next exercise automatically, after the last flash.
        // Only if the user did not leave this session in the meantime.
        const thisSession = session;
        setTimeout(() => {
          if (session === thisSession && session.stage === 2) {
            session.pending = session.words.slice();   // all words still have to be learned
            startStage(3);
          }
        }, 1100);
      }
    } else {
      busy = true;
      for (const x of pair) paint(x, "wrong");
      setTimeout(() => {
        for (const x of pair) paint(x, "normal");
        selLeft = null;
        selRight = null;
        busy = false;
      }, 600);
    }
  }

  const grid = document.createElement("div");
  grid.style.display = "grid";
  grid.style.gridTemplateColumns = "1fr 1fr";
  grid.style.gap = "24px";
  // each side gets its own random order
  grid.appendChild(column(shuffle(session.words), "left"));
  grid.appendChild(column(shuffle(session.words), "right"));
  content.appendChild(grid);
}

// How stage 3 and 4 work together:
//   session.pending = words that are not learned yet (all of them at the start)
//   session.queue   = words still to do in the current exercise
// Stage 3: the letters of the answer are shown in random order. A word is done when it was
//          written correctly once. After MAX_TRY wrong tries the answer is shown and the
//          word moves to the end of the queue to be tried again.
// Stage 4: like the normal game. Correct within MAX_TRY tries: the word moves to box 1 right away
//          and is no longer pending. Wrong: the word stays pending.
// When the queue of stage 4 is empty, the words that are still pending go through
// stage 3 and then stage 4 again, until all words are learned.

// Starts stage 3 or 4 with all pending words in random order.
function startStage(stage) {
  session.stage = stage;
  session.queue = shuffle(session.pending);
  renderStage();
}

// Returns the letters of a word in random order (spaces are left out).
// If the random order happens to equal the word, it is shuffled again.
function scrambleLetters(target) {
  const letters = target.split("").filter((c) => c !== " ");
  if (letters.length < 2) return letters;
  let mixed = shuffle(letters);
  for (let i = 0; i < 10 && mixed.join("") === letters.join(""); i++) {
    mixed = shuffle(letters);
  }
  return mixed;
}

// A word passed stage 4: it moves to box 1 and is saved immediately,
// so nothing is lost if the user leaves the session in the middle.
function promote(w) {
  session.pending = session.pending.filter((x) => x !== w);
  progress[w.target.toLowerCase()] = { box: 1 };
  saveProgress();
  updateView();   // refresh the box counters and the "New words" button
}

// Stage 3 and 4: shows the first word of the queue and lets the user guess it.
function renderWrite(content, next) {
  const w = session.queue[0];
  const stage = session.stage;
  const msg = document.querySelector("#new-msg");
  next.hidden = true;   // appears when the word is finished
  document.querySelector("#new-progress").textContent =
    "Words left in this exercise: " + session.queue.length;

  const label = document.createElement("p");
  label.textContent = "Translate:";
  content.appendChild(label);
  content.appendChild(hintElement(w.hint));

  // stage 3 only: the letters of the answer in random order, one tile per letter.
  // While typing, a tile is greyed out for every letter that was already used.
  const tiles = [];   // [{letter, el}]
  let tileRow = null; // the row that holds the tiles (stage 3 only)
  if (stage === 3) {
    const lettersLabel = document.createElement("p");
    lettersLabel.textContent = "Use these letters:";
    content.appendChild(lettersLabel);
    const row = document.createElement("div");
    tileRow = row;
    row.style.fontSize = "1.1em";   // small on purpose: the hint and the written word are what counts
    row.style.margin = "0.3em 0";
    for (const ch of scrambleLetters(w.target)) {
      const el = document.createElement("span");
      el.textContent = ch;
      el.style.display = "inline-block";
      el.style.minWidth = "1.3em";
      el.style.textAlign = "center";
      el.style.padding = "1px 5px";
      el.style.margin = "2px";
      el.style.border = "1px solid #888";
      el.style.borderRadius = "5px";
      tiles.push({ letter: ch, el });
      row.appendChild(el);
    }
    content.appendChild(row);
  }

  // board for the colored guesses. It uses the same classes as the normal board
  const board = document.createElement("div");
  board.id = "new-board";
  content.appendChild(board);

  const input = document.createElement("input");
  input.type = "text";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.setAttribute("autocapitalize", "off");   // upper/lower case matters
  input.style.fontSize = "1.4em";
  input.style.width = "60%";
  input.style.marginRight = "10px";
  const go = document.createElement("button");
  go.textContent = "Go";
  content.appendChild(input);
  content.appendChild(go);

  // greys out one tile for every typed letter (case matters, each tile can be used once)
  function updateTiles() {
    const used = tiles.map(() => false);
    for (const ch of input.value) {
      const i = tiles.findIndex((t, k) => !used[k] && t.letter === ch);
      if (i !== -1) used[i] = true;
    }
    tiles.forEach((t, k) => {
      // used letters become very light (and crossed out), so the unused ones stand out
      t.el.style.opacity = used[k] ? "0.2" : "";
      t.el.style.background = used[k] ? "#ddd" : "";
      t.el.style.textDecoration = used[k] ? "line-through" : "";
    });
  }

  let tries = 0;
  let finished = false;

  // called when the word is finished (right, or out of tries)
  function finish(ok) {
    finished = true;
    input.disabled = true;
    go.disabled = true;
    if (tileRow) tileRow.style.opacity = "0.4";   // the letters are no longer needed

    if (stage === 3) {
      if (ok) {
        session.queue.shift();   // done with this word
        msg.textContent = "Correct!";
      } else {
        session.queue.push(session.queue.shift());   // try again later
        msg.textContent = "The word is: " + w.target + ". You will try it again.";
      }
    } else {
      session.queue.shift();
      if (ok) {
        promote(w);
        msg.textContent = "Correct! " + w.target + " moves to box 1.";
      } else {
        msg.textContent = "The word is: " + w.target + ". You will practice it again.";
      }
    }

    // button text: "Finish" after the very last word, "Next exercise" when the queue is empty
    const allDone = stage === 4 && session.queue.length === 0 && session.pending.length === 0;
    next.textContent = allDone ? "Finish" : session.queue.length === 0 ? "Next exercise" : "Next";
    next.hidden = false;
    next.focus();   // so Enter continues
  }

  function submit() {
    if (finished) return;
    const guess = input.value.trim();   // upper/lower case must match
    if (!guess) {
      msg.textContent = "Enter a word";
      return;
    }
    tries++;
    addBoardRow(board, guess, scoreGuess(guess, w.target));
    input.value = "";
    updateTiles();   // all tiles are available again for the next try
    msg.textContent = "";
    if (guess === w.target) finish(true);
    else if (tries >= MAX_TRY) finish(false);
    else input.focus();
  }

  go.onclick = submit;
  input.addEventListener("input", updateTiles);   // update the grey tiles while typing
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();   // do not trigger the button that gets focus afterwards
      submit();
    }
  });
  input.focus();
}

// All words are learned: shows a summary.
function finishSession() {
  const content = document.querySelector("#new-content");
  content.innerHTML = "";
  newDialog.classList.add("finished");   // style.css: summary card like the "That was correct" window
  document.querySelector("#new-next").hidden = true;
  document.querySelector("#new-stop").textContent = "Yay!";   // does the same as Close, looks happier

  // card with a green title bar, same look as the result window of the normal game
  const card = document.createElement("div");
  card.className = "done-card";
  const title = document.createElement("h2");
  title.textContent = "Done!";
  card.appendChild(title);

  // every word as a big pair "hint - answer"
  for (const w of session.words) {
    const pair = document.createElement("div");
    pair.className = "done-pair";
    const hint = document.createElement("span");
    hint.textContent = w.hint;
    const dash = document.createElement("span");
    dash.className = "pair-dash";
    dash.textContent = " - ";
    const target = document.createElement("span");
    target.textContent = w.target;
    pair.append(hint, dash, target);
    card.appendChild(pair);
  }

  // box change for all words: [Box 0] -> [Box 1]
  const boxLine = document.createElement("div");
  boxLine.className = "done-box";
  const chip = (n) => {
    const c = document.createElement("span");
    c.className = "chip";
    c.textContent = "Box " + n;
    return c;
  };
  const arrow = document.createElement("span");
  arrow.className = "arrow up";
  arrow.textContent = "\u2192";
  boxLine.append(chip(0), arrow, chip(1));
  card.appendChild(boxLine);

  const note = document.createElement("p");
  note.className = "done-note";
  note.textContent = "Moved up!";
  // all words of the topic are learned: this is what opens the next circle on the map
  if (wordsInTopic(session.topic).every((w) => boxFrom(w.target) >= 1)) {
    note.textContent = 'Moved up! Topic "' + session.topic + '" is complete!';
  }
  card.appendChild(note);
  content.appendChild(card);
}

// Click on "Next": moves to the next word, the next exercise or the summary.
document.querySelector("#new-next").addEventListener("click", () => {
  if (!session) return;

  if (session.stage === 1) {
    if (session.index < session.words.length - 1) {
      session.index++;
    } else {
      session.stage = 2;
    }
    renderStage();
    return;
  }

  // stage 3 and 4: next word of the queue, or move on when the queue is empty
  if (session.queue.length > 0) renderStage();
  else if (session.stage === 3) startStage(4);
  else if (session.pending.length > 0) startStage(3);   // some words failed stage 4
  else finishSession();
});

// Enter always means "Next" in the session windows, so it never closes the window by accident.
// (Buttons and the input field handle Enter themselves.)
newDialog.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || ["BUTTON", "INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return;
  const next = document.querySelector("#new-next");
  e.preventDefault();
  if (!next.hidden && !next.disabled) next.click();
});

// Click on "Stop": leave the session at any time.
document.querySelector("#new-stop").addEventListener("click", () => newDialog.close());

// Runs when the dialog closes (Stop button or Escape key): forget the session.
newDialog.addEventListener("close", () => {
  session = null;
  updateNewStatus();
  renderMap();                                    // words may have reached box 1: maybe a new path opened
  if (nodeDialog.open) renderNodeDialog();
  // if the normal game had no words to ask, it can start now (words may have reached box 1)
  if (!pick) newGame();
});

//---------- backup: export and import ----------
// Words and progress only live in the browser storage of THIS page address.
// A backup is a text (JSON) with everything, so it can be saved, moved to another
// device or another address (for example from CodePen to a new place) and restored.

const backupDialog = document.querySelector("#backup-dialog");

function backupMessage(text) {
  document.querySelector("#backup-msg").textContent = text;
}

// Builds the backup text from the current words and progress.
function buildBackup() {
  return JSON.stringify({
    app: "wocable",
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    words,
    progress,
    map: mapState
  }, null, 1);
}

// Checks backup text. Returns {words, progress} on success, or {error: "..."}.
// Nothing is changed here, so a broken backup can never damage the current data.
function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    return { error: "This is not a valid backup text." };
  }
  if (!data || data.app !== "wocable" || !Array.isArray(data.words)) {
    return { error: "This does not look like a Wocable backup." };
  }

  // clean the words and drop duplicates (same answer, ignoring upper/lower case)
  const seen = new Set();
  const list = [];
  for (const raw of data.words) {
    const w = cleanWord(raw);
    if (!w) continue;
    const key = w.target.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    list.push(w);
  }
  if (list.length === 0) return { error: "The backup contains no words." };

  // keep only valid box entries (whole numbers from 1 to NUM_BOXES)
  const prog = {};
  const src = data.progress && typeof data.progress === "object" ? data.progress : {};
  for (const key of Object.keys(src)) {
    const box = src[key] && src[key].box;
    if (Number.isInteger(box) && box >= 1 && box <= NUM_BOXES) {
      prog[key.toLowerCase()] = { box };
      if (src[key].silver === true) prog[key.toLowerCase()].silver = true;
      if (src[key].gold === true) prog[key.toLowerCase()].gold = true;
    }
  }
  // map progress is optional (older backups have none)
  const m = data.map && typeof data.map === "object" ? data.map : {};
  const mapData = {
    unlocked: Array.isArray(m.unlocked) ? m.unlocked.filter((x) => typeof x === "string") : [],
    at: typeof m.at === "string" ? m.at : null
  };
  return { words: list, progress: prog, map: mapData };
}

// Click on "Backup": open the dialog with an empty field.
document.querySelector("#open-backup").addEventListener("click", (e) => {
  e.preventDefault();
  document.querySelector("#backup-text").value = "";
  backupMessage("");
  backupDialog.showModal();
});

document.querySelector("#backup-close").addEventListener("click", () => backupDialog.close());

// Click on "Export": show the backup text, try to download it as a file and to copy it.
// Not every embedded page allows downloads, so the text always stays in the field to copy by hand.
document.querySelector("#backup-export").addEventListener("click", async () => {
  const text = buildBackup();
  const field = document.querySelector("#backup-text");
  field.value = text;
  const done = [];

  try {
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "wocable-backup-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    done.push("file download started");
  } catch (err) { /* no download possible here */ }

  try {
    await navigator.clipboard.writeText(text);
    done.push("copied to the clipboard");
  } catch (err) { /* clipboard not allowed here */ }

  // something worked: the window closes. If neither download nor clipboard worked, it stays open
  // so the text in the field can be copied by hand.
  if (done.length) {
    backupDialog.close();
    return;
  }
  backupMessage("Backup created (" + words.length + " words). Nothing could be saved automatically: " +
    "copy the text in the field and keep it in a file.");
});

// Choosing a file puts its text into the field. Importing is a separate click.
document.querySelector("#backup-file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  document.querySelector("#backup-text").value = await file.text();
  backupMessage("File loaded. Click Import to restore it.");
  e.target.value = "";   // allows choosing the same file again
});

// Click on "Import": replace ALL current words and progress with the backup.
document.querySelector("#backup-import").addEventListener("click", () => {
  const result = parseBackup(document.querySelector("#backup-text").value);
  if (result.error) {
    backupMessage(result.error);
    return;
  }
  if (!confirm("Replace your current " + words.length + " words and all progress with the backup (" +
      result.words.length + " words)?")) return;

  words = result.words;
  progress = result.progress;
  ensureTopics();                                  // old backups may have words without topic
  saveWords();
  saveProgress();
  mapState = result.map;
  saveMapState();
  localStorage.setItem(BOX0_MIGRATION_KEY, "1");   // the backup already has the box 0 system
  lastWord = null;
  lastAddTopic = null;
  updateView();
  newGame();
  backupDialog.close();   // done: close the window
});

//---------- box 0 migration ----------
// One-time step for the box 0 update: before this update, words without a saved
// entry counted as box 1. Now they would count as box 0 (new words).
// So the first time the new version runs, every existing word without an entry
// gets an explicit entry for box 1. Words added later stay in box 0.
function migrateToBox0() {
  try {
    if (localStorage.getItem(BOX0_MIGRATION_KEY)) return;   // already done
    for (const w of words) {
      const key = w.target.toLowerCase();
      if (!progress[key]) progress[key] = { box: 1 };
    }
    saveProgress();
    localStorage.setItem(BOX0_MIGRATION_KEY, "1");   // remember that it was done
  } catch (err) {
    console.error("Box 0 migration failed:", err);
  }
}

//---------- logo ----------
// The logo is the word WOCABLE as letter tiles (colors are set in style.css).
// Every element with the class "logo" (top bar and the big dialogs) gets the same tiles:
// the W is light green ("logo-w"), all other tiles have the color of the page ("logo-rest").
function buildLogos() {
  document.querySelectorAll(".logo").forEach((el) => {
    el.innerHTML = "";
    "WOCABLE".split("").forEach((letter, i) => {
      const tile = document.createElement("span");
      tile.className = i === 0 ? "logo-w" : "logo-rest";
      tile.textContent = letter;
      el.appendChild(tile);
    });
  });
}


//---------- map ----------
// The map is used to add new words. Every topic is a circle on a straight line going down.
// A circle opens when all words of the topic above it are at least in box 1. Opened circles stay open.
// Colors: red = locked, green = new words waiting, dark violet = nothing new left.

const MAP_KEY = "wocable-map";
const ROW_H = 78;                // height of one row in px (must match --row in style.css)
const MAP_PAD = 26;              // space above the first row in px (must match style.css)
let mapState = loadMapState();   // {unlocked: [lower-case topic names], at: topic name where the turtle stands}
let currentMap = null;           // {nodes: [{topic, requires: [topic names]}]}, built from the current topics
let playerIdx = null;            // index of the circle the turtle stands on
let walking = false;             // true while the turtle is moving, ignores clicks
let openNode = -1;               // index of the circle shown in the node window
const nodeDialog = document.querySelector("#node-dialog");
const mapEl = document.querySelector("#map");

function loadMapState() {
  try {
    const raw = JSON.parse(localStorage.getItem(MAP_KEY));
    if (raw && Array.isArray(raw.unlocked)) return { unlocked: raw.unlocked, at: raw.at || null };
  } catch (err) { /* no saved map yet */ }
  return { unlocked: [], at: null };
}
function saveMapState() {
  localStorage.setItem(MAP_KEY, JSON.stringify(mapState));
}

// One circle per topic, in the order of the topics. Each topic needs the one before it.
function buildMap() {
  const topics = topicNames();
  return { nodes: topics.map((topic, i) => ({ topic, requires: i > 0 ? [topics[i - 1]] : [] })) };
}

// All words of the topics a circle needs are at least in box 1.
function requirementsDone(node) {
  return node.requires.every((r) => {
    const list = wordsInTopic(r);
    return list.length > 0 && list.every((w) => boxFrom(w.target) >= 1);
  });
}

function isUnlocked(i) {
  return i === 0 || mapState.unlocked.includes(currentMap.nodes[i].topic.toLowerCase());
}

// Unlocks every circle whose requirements are done (and remembers it). Returns the names of new ones.
function updateUnlocks() {
  const fresh = [];
  currentMap.nodes.forEach((nd, i) => {
    if (!isUnlocked(i) && requirementsDone(nd)) {
      mapState.unlocked.push(nd.topic.toLowerCase());
      fresh.push(nd.topic);
    }
  });
  if (fresh.length) saveMapState();
  return fresh;
}

// Learned = in box 1 or higher.
function topicProgress(topic) {
  const list = wordsInTopic(topic);
  const flag = (w, name) => !!(progress[w.target.toLowerCase()] && progress[w.target.toLowerCase()][name]);
  return {
    total: list.length,
    learned: list.filter((w) => boxFrom(w.target) >= 1).length,
    silver: list.filter((w) => flag(w, "silver")).length,   // includes the gold words
    gold: list.filter((w) => flag(w, "gold")).length
  };
}

// Puts the turtle next to its circle.
function placeTurtle(el) {
  el.style.top = (MAP_PAD + playerIdx * ROW_H + 12) + "px";
}

// Draws the whole map again (line, circles, names, turtle). Cheap, so it is called whenever something changes.
function renderMap() {
  currentMap = buildMap();
  const fresh = updateUnlocks();
  const nodes = currentMap.nodes;

  // start position: the saved circle, or the first one
  if (playerIdx === null) {
    playerIdx = nodes.findIndex((nd) => nd.topic.toLowerCase() === String(mapState.at).toLowerCase());
  }
  if (playerIdx < 0 || playerIdx >= nodes.length || !isUnlocked(playerIdx)) playerIdx = 0;

  mapEl.innerHTML = "";
  mapEl.style.height = (MAP_PAD * 2 + nodes.length * ROW_H) + "px";

  const line = document.createElement("div");
  line.className = "map-line";
  line.style.top = (MAP_PAD + ROW_H / 2) + "px";
  line.style.height = Math.max(0, (nodes.length - 1) * ROW_H) + "px";
  mapEl.appendChild(line);

  nodes.forEach((nd, i) => {
    const p = topicProgress(nd.topic);
    const open = isUnlocked(i);
    const fresh0 = wordsInTopic(nd.topic).filter((w) => boxFrom(w.target) === 0).length;

    const row = document.createElement("div");
    row.className = "map-row " + (!open ? "locked" : fresh0 > 0 ? "has-new" : "done");
    row.dataset.index = i;
    row.style.top = (MAP_PAD + i * ROW_H) + "px";

    const dot = document.createElement("div");
    dot.className = "dot";
    dot.textContent = open ? String(i + 1) : "\u{1F512}";

    const name = document.createElement("div");
    name.className = "map-name";
    name.textContent = nd.topic;
    const sub = document.createElement("span");
    sub.textContent = !open ? "locked" : fresh0 > 0 ? fresh0 + " new words waiting" : p.learned + " / " + p.total + " in practice";
    name.appendChild(sub);

    // silver and gold: only shown when there is at least one
    if (open && p.silver > 0) {
      const medals = document.createElement("span");
      medals.textContent = p.silver + " silver" + (p.gold > 0 ? " \u00B7 " + p.gold + " gold" : "");
      name.appendChild(medals);
      // the circle is filled from the left: gold first, then silver, then the normal color
      const total = Math.max(1, p.total);
      dot.style.setProperty("--g", (p.gold / total * 100) + "%");
      dot.style.setProperty("--s", (p.silver / total * 100) + "%");
    }

    row.append(dot, name);
    mapEl.appendChild(row);
  });

  const turtle = document.createElement("div");
  turtle.className = "player";
  turtle.textContent = "\u{1F422}";   // turtle
  placeTurtle(turtle);
  mapEl.appendChild(turtle);

  if (fresh.length) {
    document.querySelector("#map-msg").textContent = "\u{1F389} New path opened: " + fresh.join(", ") + "!";
    if (mapReady) {
      for (const topic of fresh) peekQueue.push({ kind: "unlock", topic });
      flushToasts();
    }
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Click or tap on a circle: the turtle walks there row by row, then the window opens.
// Locked circles explain what is missing.
async function walkToNode(i, openAfter = true) {
  if (walking) return;
  const nd = currentMap.nodes[i];
  const msg = document.querySelector("#map-msg");
  if (!isUnlocked(i)) {
    msg.textContent = "\u{1F512} Locked: learn all words of \"" + nd.requires.join(", ") + "\" first (box 1 or higher).";
    return;
  }
  msg.textContent = "";
  walking = true;
  const turtle = mapEl.querySelector(".player");
  const dir = i > playerIdx ? 1 : -1;
  while (playerIdx !== i) {
    playerIdx += dir;
    placeTurtle(turtle);
    turtle.scrollIntoView({ block: "center", behavior: "smooth" });
    await sleep(260);
  }
  mapState.at = nd.topic;
  saveMapState();
  walking = false;
  if (openAfter) openNodeWindow(i);
}

mapEl.addEventListener("click", (e) => {
  const row = e.target.closest(".map-row");
  if (!row || row.classList.contains("done")) return;   // finished (violet) circles do nothing
  walkToNode(Number(row.dataset.index));
});

// Keyboard: arrow keys jump to the previous / next circle (the turtle walks there by itself), Enter opens it.
mapEl.addEventListener("keydown", (e) => {
  if (walking) return;
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    const row = mapEl.querySelector('.map-row[data-index="' + playerIdx + '"]');
    if (row && !row.classList.contains("done")) openNodeWindow(playerIdx);
    return;
  }
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const target = playerIdx + step;
  if (target < 0 || target >= currentMap.nodes.length) return;
  walkToNode(target, false);   // false: do not open the window after arriving
});

// What can be done at a circle: learn the new words of this topic. If box 1 is too full, say so
// and offer the practice page instead.
function renderNodeDialog() {
  const nd = currentMap.nodes[openNode];
  if (!nd) return;
  const p = topicProgress(nd.topic);
  const fresh = wordsInTopic(nd.topic).filter((w) => boxFrom(w.target) === 0).length;
  const box1Full = countInBox(1) >= BOX1_LIMIT;

  document.querySelector("#node-title").textContent = nd.topic;
  document.querySelector("#node-progress").textContent = p.learned + " of " + p.total + " words in practice." +
    (p.silver > 0 ? "\n" + p.silver + " silver" + (p.gold > 0 ? " \u00B7 " + p.gold + " gold" : "") : "");

  // box 1 full: no new words possible, show the practice button instead of "New words"
  document.querySelector("#node-new").hidden = box1Full;
  document.querySelector("#node-practice").hidden = !box1Full;
  document.querySelector("#node-new").disabled = fresh === 0;

  document.querySelector("#node-msg").textContent = box1Full
    ? "You can't add new words while box 1 has " + BOX1_LIMIT + " or more words. Practice first."
    : fresh + " new words waiting.";
}

function openNodeWindow(i) {
  openNode = i;
  renderNodeDialog();
  nodeDialog.showModal();
  // the main action is focused, so Enter starts it without the mouse (Close is only the browser's default)
  const main = document.querySelector("#node-new").hidden || document.querySelector("#node-new").disabled
    ? document.querySelector("#node-practice")
    : document.querySelector("#node-new");
  if (!main.hidden) main.focus();
}

document.querySelector("#node-close").addEventListener("click", () => nodeDialog.close());

// "Practice" in the window: back to the practice page.
document.querySelector("#node-practice").addEventListener("click", () => {
  nodeDialog.close();
  showPage("game");
});

// "New words" at a circle: a session for exactly this topic.
document.querySelector("#node-new").addEventListener("click", () => {
  nodeDialog.close();   // after the session you land on the map and see what changed
  startNewWords(currentMap.nodes[openNode].topic);
});

// Two pages: the game (home, practices all learned words) and the map (adds new words).
// The top bar button switches between them: on the game page it says "Overview", on the map page "Practice".
function showPage(name) {
  document.querySelector("#map-page").hidden = name !== "map";
  document.querySelector("#game").hidden = name !== "game";   // the box overview at the side stays visible on both pages
  const button = document.querySelector("#open-map");
  button.textContent = name === "map" ? "Practice" : "Overview";
  button.dataset.mode = name === "map" ? "practice" : "map";   // style.css picks the emoji from this
  if (name === "map") {
    document.querySelector("#map-msg").textContent = "";
    renderMap();
    mapEl.focus({ preventScroll: true });
  } else if (!pick) {
    newGame();   // words may have been learned on the map
  }
}
document.querySelector("#open-map").addEventListener("click", () => {
  showPage(document.querySelector("#map-page").hidden ? "map" : "game");
});

//---------- silver and gold ----------
// A word that reaches box 8 becomes SILVER and gets a reverse card (hint and answer swapped) in box 1.
// When the reverse card reaches box 8 too, the word becomes GOLD.
// Silver is kept until the word falls back into box 1 (then silver and gold are gone).
// Gold is also lost when the word or its reverse card falls into box 1.
// The flags are stored in the progress entry: progress["apple"] = {box, silver: true, gold: true}.
// Reverse cards are normal words with rev: true and of: "apple" (the lower-case answer of the original).

// The reverse card of a word, or undefined.
function copyOf(w) {
  const key = w.target.toLowerCase();
  return words.find((x) => x.rev && x.of === key);
}

// Creates the reverse card. Returns it, or null if its answer (= the hint of the word) already exists.
function makeReverseCard(w) {
  const answer = w.hint;
  if (words.some((x) => x.target.toLowerCase() === answer.toLowerCase())) return null;
  const card = { hint: w.target, target: answer, topic: w.topic, rev: true, of: w.target.toLowerCase() };
  words.push(card);
  progress[answer.toLowerCase()] = { box: 1 };
  return card;
}

const warnedClash = new Set();   // words we already warned about (once per visit)

// Checks all words for medal changes. Safe to call at any time: it only acts on changes.
// While the page starts (mapReady is false) it works silently, so old words in box 8 get their medals without bubbles.
function syncMedals() {
  const news = [];
  let progressChanged = false, wordsChanged = false;

  // reverse cards whose original is gone are removed
  const before = words.length;
  words = words.filter((w) => !w.rev || words.some((o) => !o.rev && o.target.toLowerCase() === w.of));
  if (words.length !== before) wordsChanged = true;

  for (const w of words) {
    if (w.rev) continue;
    const key = w.target.toLowerCase();
    const p = progress[key];
    if (!p) continue;   // box 0

    // back in box 1: all medals are lost
    if (p.box <= 1) {
      if (p.silver || p.gold) { delete p.silver; delete p.gold; progressChanged = true; }
      continue;
    }
    if (p.box === NUM_BOXES && !p.silver) {
      p.silver = true;
      progressChanged = true;
      news.push({ type: "silver", w });
    }
    if (!p.silver) continue;

    // silver words need a reverse card (also repairs words that had a name clash before)
    let card = copyOf(w);
    if (!card) {
      card = makeReverseCard(w);
      if (card) {
        wordsChanged = progressChanged = true;
        if (!news.some((n) => n.w === w)) news.push({ type: "card", w });
      } else if (!warnedClash.has(key)) {
        warnedClash.add(key);
        news.push({ type: "clash", w });
      }
    }
    if (!card) continue;

    const cardBox = boxFrom(card.target);
    if (cardBox === NUM_BOXES && !p.gold) {
      p.gold = true;
      progressChanged = true;
      news.push({ type: "gold", w });
    } else if (p.gold && cardBox <= 1) {
      delete p.gold;   // the reverse card fell into box 1
      progressChanged = true;
    }
  }

  if (progressChanged) saveProgress();
  if (wordsChanged) saveWords();

  if (!mapReady) return;
  for (const n of news) {
    const q = '"' + n.w.target + '"';
    if (n.type === "silver" || n.type === "gold") {
      const tp = topicProgress(n.w.topic);
      const silverNow = n.type === "silver" ? 1 : 0, goldNow = n.type === "gold" ? 1 : 0;
      let text;
      if (n.type === "gold") text = "\u{1F947} " + q + " is now gold! You know it in both directions.";
      else text = "\u{1F948} " + q + " is now silver!" + (copyOf(n.w)
        ? ' A reverse card ("' + n.w.target + '" \u2192 "' + n.w.hint + '") was added to box 1.' : "");
      peekQueue.push({
        kind: n.type, topic: n.w.topic, text,
        before: { silver: tp.silver - silverNow, gold: tp.gold - goldNow }
      });
    } else if (n.type === "card") {
      toast('\u{1F948} The reverse card for ' + q + ' was added to box 1.');
    } else if (n.type === "gold") {
      toast("\u{1F947} " + q + " is now gold! You know it in both directions.");
    } else if (n.type === "clash") {
      toast("\u{1F948} " + q + ' is silver, but its reverse card can not be added: the answer "' + n.w.hint +
        '" already exists. Edit the hint of ' + q + ' in "Show all words" (for example "' + n.w.hint + ' (note)"), then the card is added.', 8000);
    }
  }
  flushToasts();   // show the peek windows (or the bubbles) now, if no window is open
}

//---------- event bubbles ----------
// A small bubble at the top right tells about events, like in Super Mario World when a path opens:
// - a new circle on the map opened (all words of the topic above are in box 1 or higher)
// - new words can be added again (box 1 dropped below BOX1_LIMIT)
// Bubbles wait while a window is open and appear when it closes.
let mapReady = false;        // false while the page starts, so nothing is announced on load
let wasBox1Full = null;      // was box 1 full at the last check? (null = not checked yet)
const toastQueue = [];

// ms = how long the bubble stays (default 4 seconds)
function toast(text, ms = 4000) {
  toastQueue.push({ text, ms });
  flushToasts();
}

// Runs a moment later (setTimeout 0), so a result window that opens right after the event is already there
// and the bubble / peek window waits for it.
function flushToasts() {
  setTimeout(doFlushToasts, 0);
}
function doFlushToasts() {
  if (document.querySelector("dialog[open]")) return;   // shown later, when the window closes
  if (peekQueue.length) { showNextPeek(); return; }     // peek windows come first, bubbles wait until they are closed
  const box = document.querySelector("#toast");
  while (toastQueue.length) {
    const { text, ms } = toastQueue.shift();
    const item = document.createElement("div");
    item.className = "toast-item";
    item.textContent = text;
    const remove = () => { item.classList.add("out"); setTimeout(() => item.remove(), 450); };
    item.addEventListener("click", remove);
    setTimeout(remove, ms);
    box.appendChild(item);
  }
}

// ---- peek window (like the path opening in Super Mario World) ----
// Shows the circle as it was, then the change: a locked circle opens, or the silver / gold fill grows.
// Events wait in peekQueue while another window is open.
const peekQueue = [];
const peekDialog = document.querySelector("#peek-dialog");
let peekTimers = [];

// Builds one circle row for the peek window. state: "locked" | "has-new" | "done".
function peekRow(top, state, number, topic, subLines, gold, silver) {
  const row = document.createElement("div");
  row.className = "map-row " + state;
  row.style.top = top + "px";
  const dot = document.createElement("div");
  dot.className = "dot";
  dot.textContent = state === "locked" ? "\u{1F512}" : String(number);
  dot.style.setProperty("--g", gold + "%");
  dot.style.setProperty("--s", silver + "%");
  const name = document.createElement("div");
  name.className = "map-name";
  name.textContent = topic;
  for (const line of subLines) {
    const sub = document.createElement("span");
    sub.textContent = line;
    name.appendChild(sub);
  }
  row.append(dot, name);
  return row;
}

// The sub lines of a topic circle: progress, and silver / gold when there are some.
function topicLines(topic, silver, gold) {
  const p = topicProgress(topic);
  const lines = [p.learned + " / " + p.total + " in practice"];
  if (silver > 0) lines.push(silver + " silver" + (gold > 0 ? " \u00B7 " + gold + " gold" : ""));
  return lines;
}

function showNextPeek() {
  const ev = peekQueue.shift();
  if (!ev) return;
  peekTimers.forEach(clearTimeout);
  peekTimers = [];
  const later = (ms, fn) => peekTimers.push(setTimeout(fn, ms));

  const stage = document.querySelector("#peek-stage");
  stage.innerHTML = "";
  const nodes = currentMap.nodes;
  const i = nodes.findIndex((n) => n.topic.toLowerCase() === ev.topic.toLowerCase());
  const p = topicProgress(ev.topic);
  const fresh = wordsInTopic(ev.topic).some((w) => boxFrom(w.target) === 0);
  const state = fresh ? "has-new" : "done";

  if (ev.kind === "unlock") {
    // the circle above, a dotted road growing down to the new circle, which is locked first and then opens
    document.querySelector("#peek-title").textContent = "New path!";
    stage.style.height = (ROW_H * 2) + "px";
    const prev = nodes[i - 1];
    const line = document.createElement("div");
    line.className = "map-line peek-line";
    line.style.top = (ROW_H / 2) + "px";
    line.style.height = ROW_H + "px";
    stage.appendChild(line);
    stage.appendChild(peekRow(0, "done", i, prev.topic, [], 0, 0));
    const row = peekRow(ROW_H, "locked", i + 1, ev.topic, ["locked"], 0, 0);
    stage.appendChild(row);
    const dot = row.querySelector(".dot");
    later(1100, () => dot.classList.add("shake"));
    later(1800, () => {
      dot.classList.remove("shake");
      row.className = "map-row " + state;
      dot.textContent = String(i + 1);
      dot.classList.add("pop");
      row.querySelector(".map-name span").textContent = fresh ? "new words waiting" : p.learned + " / " + p.total + " in practice";
    });
    document.querySelector("#peek-text").textContent = 'New circle opened: "' + ev.topic + '"!';
  } else {
    // one circle: the fill goes from the old amount to the new one
    document.querySelector("#peek-title").textContent = ev.kind === "gold" ? "Gold!" : "Silver!";
    stage.style.height = ROW_H + "px";
    const total = Math.max(1, p.total);
    const pct = (n) => (n / total * 100);
    const row = peekRow(0, state, i + 1, ev.topic, topicLines(ev.topic, ev.before.silver, ev.before.gold), pct(ev.before.gold), pct(ev.before.silver));
    stage.appendChild(row);
    const dot = row.querySelector(".dot");
    later(700, () => {
      dot.style.setProperty("--g", pct(p.gold) + "%");
      dot.style.setProperty("--s", pct(p.silver) + "%");
      dot.classList.add("pop");
      const subs = row.querySelectorAll(".map-name span");
      subs[0].textContent = p.learned + " / " + p.total + " in practice";
      if (subs[1]) subs[1].textContent = topicLines(ev.topic, p.silver, p.gold)[1];
      else row.querySelector(".map-name").appendChild(Object.assign(document.createElement("span"), { textContent: topicLines(ev.topic, p.silver, p.gold)[1] }));
    });
    document.querySelector("#peek-text").textContent = ev.text;
  }
  peekDialog.showModal();
  document.querySelector("#peek-ok").focus();
}

document.querySelector("#peek-ok").addEventListener("click", () => peekDialog.close());
peekDialog.addEventListener("close", () => { peekTimers.forEach(clearTimeout); peekTimers = []; });
// "close" does not bubble, so listen in the capture phase to see every window closing
document.addEventListener("close", flushToasts, true);

// Called from updateView: tells when box 1 has room again.
function checkBox1Room() {
  const full = countInBox(1) >= BOX1_LIMIT;
  if (mapReady && wasBox1Full && !full && countInBox(0) > 0) {
    toast("\u{1F513} New words unlocked: box 1 has room again!");
  }
  wasBox1Full = full;
}

//---------- guided tour ----------
// A short tour for new users: every step darkens the page, leaves a hole around one element and shows a bubble with the text.
// It starts by itself on the first visit, and the "?" button at the top right starts it again.
// Steps with page: "map" switch to the map first.
const tourSteps = [
  { target: null, page: "game", title: "Welcome to Wocable!",
    text: "This quick tour shows how everything works. It takes about a minute." },
  { target: "#game", page: "game", title: "Practice",
    text: "You see a word and type its translation. You have 3 tries, and upper/lower case counts. Colors: green = right letter in the right place, yellow = letter is in the word but elsewhere, gray = not in the word." },
  { target: "#boxView", page: "game", title: "Boxes",
    text: "Your words live in boxes 0 to 8. Right on the first try: +2 boxes. Right in 2 or 3 tries: +1. Wrong: -2. Words in low boxes come up more often. Box 0 holds new words that are not learned yet." },
  { target: "#open-vocab", page: "game", title: "Add Vocabulary",
    text: "Add your own words here: one pair per line, like \"Haus ; house\" (separate with ; or a Tab). Choose a topic. A topic holds 5 to 15 words." },
  { target: "#open-new", page: "game", title: "New words",
    text: "Learn 5 new words at a time in four short exercises: read, connect, write, test. The button is locked when there are no new words, or when box 1 already has 25 words or more. Practice first, then add new ones." },
  { target: "#open-list", page: "game", title: "Show all words",
    text: "See every word with its box. Sort, search, edit or delete words." },
  { target: "#map", page: "map", title: "Overview (the map)",
    text: "Every circle is a topic. Red = locked, green = new words waiting, violet = nothing new left. A circle opens when all words of the topic above are in box 1 or higher. Click a green circle to learn its words. When words reach box 8 the circle fills with silver, and with gold when the reverse card gets there too." },
  { target: "#open-backup", page: "game", title: "Backup",
    text: "Your words and progress are saved only in this browser. Export a backup from time to time. Import brings it back, for example on another device." },
  { target: null, page: "game", title: "That's it!",
    text: "Have fun learning. Press the ? at the top right to see this tour again." }
];
let tourIndex = -1;   // -1 = tour is not running
const tourEl = document.querySelector("#tour");

function startTour() {
  tourIndex = 0;
  tourEl.hidden = false;
  renderTourStep();
  document.querySelector("#tour-next").focus();
}

function endTour() {
  tourIndex = -1;
  tourEl.hidden = true;
  localStorage.setItem(TOUR_KEY, "1");
  showPage("game");
  window.scrollTo(0, 0);
}

// Shows the current step: switches the page, puts the hole around the target and the bubble next to it.
function renderTourStep() {
  const step = tourSteps[tourIndex];
  showPage(step.page);
  document.querySelector("#tour-title").textContent = step.title;
  document.querySelector("#tour-text").textContent = step.text;
  document.querySelector("#tour-count").textContent = (tourIndex + 1) + " / " + tourSteps.length;
  document.querySelector("#tour-back").disabled = tourIndex === 0;
  const last = tourIndex === tourSteps.length - 1;
  document.querySelector("#tour-next").textContent = last ? "Done" : "Next";
  document.querySelector("#tour-next").classList.toggle("last", last);

  const target = step.target ? document.querySelector(step.target) : null;
  tourEl.classList.toggle("no-target", !target);
  if (target) target.scrollIntoView({ block: "center" });
  // wait one frame so scrolling and page switch are done before measuring
  requestAnimationFrame(positionTour);
}

function positionTour() {
  if (tourIndex < 0) return;
  const step = tourSteps[tourIndex];
  const bubble = document.querySelector(".tour-bubble");
  const hole = document.querySelector(".tour-hole");
  const target = step.target ? document.querySelector(step.target) : null;
  const w = bubble.offsetWidth, h = bubble.offsetHeight;

  if (!target) {   // no target: bubble in the middle of the screen
    bubble.style.left = Math.max(8, (innerWidth - w) / 2) + "px";
    bubble.style.top = Math.max(8, (innerHeight - h) / 2) + "px";
    return;
  }
  const r = target.getBoundingClientRect();
  const pad = 6;
  hole.style.left = (r.left - pad) + "px";
  hole.style.top = (r.top - pad) + "px";
  hole.style.width = (r.width + 2 * pad) + "px";
  hole.style.height = (r.height + 2 * pad) + "px";

  // bubble below the target, or above if there is no room, or at the bottom of the screen
  let top = r.bottom + pad + 12;
  if (top + h > innerHeight - 8) top = r.top - pad - 12 - h;
  if (top < 8) top = innerHeight - h - 8;
  bubble.style.top = top + "px";
  bubble.style.left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), innerWidth - w - 8) + "px";
}

function tourNext() {
  if (tourIndex >= tourSteps.length - 1) endTour();
  else { tourIndex++; renderTourStep(); }
}
function tourBack() {
  if (tourIndex > 0) { tourIndex--; renderTourStep(); }
}

document.querySelector("#tour-next").addEventListener("click", tourNext);
document.querySelector("#tour-back").addEventListener("click", tourBack);
document.querySelector("#tour-skip").addEventListener("click", endTour);
document.querySelector("#open-help").addEventListener("click", startTour);
window.addEventListener("resize", positionTour);
// keyboard: Enter / right arrow = next, left arrow = back, Escape = skip
document.addEventListener("keydown", (e) => {
  if (tourIndex < 0) return;
  if (e.key === "Escape") { e.preventDefault(); endTour(); }
  else if (e.key === "ArrowRight") { e.preventDefault(); tourNext(); }
  else if (e.key === "ArrowLeft") { e.preventDefault(); tourBack(); }
});

//---------- start ----------
// Order matters: load the saved words first, give them topics, convert old progress to the box 0 system,
// then build the box overview, fill it with the counters and finally start the first round.
buildLogos();
loadWords();
ensureTopics();    // every word needs a topic (old words get "Grundwortschatz")
migrateToBox0();   // must run after loadWords() and before the first view/game
buildView();
updateView();
newGame();
showPage("game");   // the game is the home screen
// the map is opened with the "Overview" button
mapReady = true;
if (isFirstVisit && !localStorage.getItem(TOUR_KEY)) startTour();   // new users get the tour once