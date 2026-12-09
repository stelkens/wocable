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
  progress[key] = { box: newBox };
  saveProgress();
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
  //index = box number, so counts[0] is box 0 (new words)
  const counts = Array(NUM_BOXES + 1).fill(0);
  for (const w of words){
    counts[boxFrom(w.target)]++;
  }
  for (let i = 0; i <= NUM_BOXES; i++){
    document.querySelector(`#box-${i} b`).textContent = counts[i];
  }
  updateNewStatus();   //the "New words" link depends on how many words are in box 0 and box 1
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

function endOfGame(titel, oldBox, newBox) {
  locked = true;
  document.querySelector("#correct-title").textContent = titel;
  document.querySelector("#correct-text").textContent = pick.hint + " -> " + secret;
  document.querySelector("#correct").showModal();
  document.querySelector("#correct-box").textContent = "Box " + oldBox + " -> Box " + newBox;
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

  //builds html
  let html = "";
  for (let i = 0; i < n; i++) {
    html += `<span class="${result[i]}">${guess[i]}</span>`;
  }

  document.querySelector("#board").innerHTML += "<p>" + html + "</p>";

  count++;
  input.value = "";
  input.focus();

  // right word or out of tries: show window with both words and button for next game
  if (guess === secret || count >= MAX_TRY) {
    const win = guess === secret;
    const { oldBox, newBox } = changeBox(secret, count, win);
    updateView();
    endOfGame(win ? "That was correct!" : "For next time. It's:", oldBox, newBox);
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
  return hint && target ? { hint, target } : null;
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

// Click on "Add words": clear the text field and the message, then open the dialog.
document.querySelector("#open-vocab").addEventListener("click", (e) => {
  e.preventDefault();   // the link has href="#", so stop the page from jumping to the top
  document.querySelector("#vocab-text").value = "";
  document.querySelector("#vocab-msg").textContent = "";
  document.querySelector("#vocab-dialog").showModal();
});

// Click on "Close": close the dialog without changing anything.
document.querySelector("#vocab-cancel").addEventListener("click", () => {
  document.querySelector("#vocab-dialog").close();
});

// Click on "Add": parse the text and add only words that are not in the list yet.
// Existing words are skipped, so their boxes (progress) are never reset.
document.querySelector("#vocab-save").addEventListener("click", () => {
  const parsed = parseVocab(document.querySelector("#vocab-text").value);
  const msg = document.querySelector("#vocab-msg");
  if (!parsed.length) {
    msg.textContent = "No valid lines found.";
    return;
  }

  // set of all targets we already have (lower case, so "House" and "house" count as the same word)
  const known = new Set(words.map((w) => w.target.toLowerCase()));
  const fresh = [];   // words that are really new
  let skipped = 0;    // words that already exist
  for (const w of parsed) {
    const key = w.target.toLowerCase();
    if (known.has(key)) {
      skipped++;
      continue;
    }
    known.add(key);   // also catches duplicates inside the pasted text itself
    fresh.push(w);
  }

  // only touch the stored list if something was actually added
  if (fresh.length > 0) {
    words.push(...fresh);
    saveWords();
  }
  document.querySelector("#vocab-text").value = "";   // empty the field for the next paste
  msg.textContent = fresh.length + " added to box 0, " + skipped + " already in the list.";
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
    !q || w.hint.toLowerCase().includes(q) || w.target.toLowerCase().includes(q));

  // alphabetical comparison that ignores upper/lower case and handles umlauts
  const alpha = (a, b) => a.localeCompare(b, undefined, { sensitivity: "base" });

  list.sort((a, b) => {
    if (sort === "hint") return alpha(a.hint, b.hint);
    if (sort === "target") return alpha(a.target, b.target);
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
        if (selectAllBox.checked) selected.add(w);
        else selected.delete(w);
      }
      syncDeleteUI();
    };
    addCell(head, selectAllBox, "th");
  }
  addCell(head, "Hint", "th");
  addCell(head, "Answer", "th");
  addCell(head, "Box", "th");
  table.appendChild(head);

  // one row per visible word
  for (const w of shownWords) {
    const tr = document.createElement("tr");

    if (listMode === "delete") {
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

    if (listMode === "edit") {
      // editable fields; their values are only read when "Save all" is clicked
      const hintInput = document.createElement("input");
      hintInput.value = w.hint;
      const targetInput = document.createElement("input");
      targetInput.value = w.target;
      editRows.push({ w, hintInput, targetInput });
      addCell(tr, hintInput);
      addCell(tr, targetInput);
    } else {
      addCell(tr, w.hint);
      addCell(tr, w.target);
    }

    // the box is display only; it changes by playing the game
    addCell(tr, "Box " + boxFrom(w.target));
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
  if (n >= words.length) {
    listMessage("At least one word must remain. Untick one word and try again.");
    return;
  }
  if (!confirm("Delete " + n + " word(s)?")) return;

  for (const w of selected) {
    delete progress[w.target.toLowerCase()];   // forget its box; a re-added word starts in box 1 again
  }
  words = words.filter((w) => !selected.has(w));   // keep only the words that were not ticked
  saveProgress();
  saveWords();
  listChanged = true;
  updateView();   // refresh the box counters on the side
  setMode("view");
  listMessage("Deleted " + n + " word(s).");
}

// Saves all edits of the edit mode at once.
// Step 1 checks everything. If anything is wrong, nothing is saved.
// Step 2 applies all changes together.
function saveAll() {
  // remove red marks from a previous attempt
  for (const r of editRows) {
    r.hintInput.style.outline = "";
    r.targetInput.style.outline = "";
  }

  // --- step 1: validate ---
  const newHint = new Map();     // word object -> hint after saving
  const newTarget = new Map();   // word object -> answer after saving
  for (const r of editRows) {
    const hint = r.hintInput.value.trim();
    const target = r.targetInput.value.trim();
    if (!hint || !target) {
      (!hint ? r.hintInput : r.targetInput).style.outline = "2px solid red";
      listMessage("Hint and answer must not be empty.");
      return;
    }
    newHint.set(r.w, hint);
    newTarget.set(r.w, target);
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

  // --- step 2: apply ---
  // rows where hint or answer really changed (case differences count as a change)
  const changed = editRows.filter((r) =>
    newHint.get(r.w) !== r.w.hint || newTarget.get(r.w) !== r.w.target);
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
    else delete progress[key];   // word was in box 1 (no entry): don't inherit an old entry
  });

  for (const r of changed) {
    // keep the "last word" check working after a rename
    if (lastWord === r.w.target) lastWord = newTarget.get(r.w);
    r.w.hint = newHint.get(r.w);
    r.w.target = newTarget.get(r.w);
  }

  saveProgress();
  saveWords();
  listChanged = true;
  updateView();
  setMode("view");
  listMessage("Saved " + changed.length + " change(s).");
}

// Click on "All words": reset search, show the read-only view and open the dialog.
document.querySelector("#open-list").addEventListener("click", (e) => {
  e.preventDefault();
  listChanged = false;
  document.querySelector("#list-search").value = "";
  setMode("view");
  listMessage("");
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
// The "New words" link starts a learning session with a few words from box 0.
// Stage 1: read out loud   Stage 2: connect the words
// Stage 3: write the word  Stage 4: final test   (stage 3 and 4 follow in the next update)

const NEW_SESSION_SIZE = 5;   // how many new words are learned per session
const BOX1_LIMIT = 25;        // the link is locked when box 1 already has this many words
const STAGE_NAMES = ["", "Read out loud", "Connect the words", "Write the word", "Final test"];

const newDialog = document.querySelector("#new-dialog");
let session = null;   // {words: [...5 word objects], stage: 1-4, index: position in stage 1}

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
    return { ok: false, text: "No new words in box 0." };
  }
  if (box1 >= BOX1_LIMIT) {
    return { ok: false, text: "Box 1 has " + box1 + " words. Practice those first (needs fewer than " + BOX1_LIMIT + ")." };
  }
  return { ok: true, text: fresh + " new word(s) waiting." };
}

// Updates the "New words" link: the number in brackets is the amount of words in box 0.
// If the link is locked because box 1 is full, the reason is shown next to it.
// Called at the end of updateView(), so it is always up to date.
function updateNewStatus() {
  const a = newWordsAvailability();
  document.querySelector("#open-new").textContent = "New words (" + countInBox(0) + ")";
  // no extra text when there are simply no new words; the "(0)" says it already
  document.querySelector("#new-status").textContent = !a.ok && countInBox(0) > 0 ? a.text : "";
}

// Takes the next words from box 0 in the order they were added (max NEW_SESSION_SIZE).
// A word is skipped if another chosen word has the same hint,
// because that would make "connect the words" ambiguous.
function pickSessionWords() {
  const chosen = [];
  const hints = new Set();
  for (const w of words) {
    if (boxFrom(w.target) !== 0) continue;
    const h = w.hint.toLowerCase();
    if (hints.has(h)) continue;
    hints.add(h);
    chosen.push(w);
    if (chosen.length === NEW_SESSION_SIZE) break;
  }
  return chosen;
}

// Click on "New words": start a session if allowed, otherwise show why not.
document.querySelector("#open-new").addEventListener("click", (e) => {
  e.preventDefault();
  const a = newWordsAvailability();
  if (!a.ok) {
    document.querySelector("#new-status").textContent = a.text;   // tell the user why it is locked
    return;
  }

  session = { words: pickSessionWords(), stage: 1, index: 0 };
  newDialog.showModal();
  renderStage();
});

// Draws the current stage into the dialog. Called at the start and after every step.
function renderStage() {
  const content = document.querySelector("#new-content");
  content.innerHTML = "";
  document.querySelector("#new-msg").textContent = "";
  document.querySelector("#new-progress").textContent = "";
  document.querySelector("#new-title").textContent =
    "Stage " + session.stage + "/4: " + STAGE_NAMES[session.stage];

  const next = document.querySelector("#new-next");
  next.hidden = false;
  next.textContent = "Next";

  if (session.stage === 1) renderReadAloud(content, next);
  else if (session.stage === 2) renderConnect(content, next);
  else renderComingSoon(content, next);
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
  const pair = document.createElement("p");
  pair.style.fontSize = "1.6em";
  // textContent (not innerHTML), so special characters in the words can never break the page
  pair.textContent = w.hint + "  →  " + w.target;
  content.appendChild(prompt);
  content.appendChild(pair);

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
      el.style.margin = "4px 0";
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
            session.stage = 3;
            renderStage();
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
  grid.style.gap = "12px";
  // each side gets its own random order
  grid.appendChild(column(shuffle(session.words), "left"));
  grid.appendChild(column(shuffle(session.words), "right"));
  content.appendChild(grid);
}

// Placeholder until stage 3 and 4 are built. The words stay in box 0.
function renderComingSoon(content, next) {
  const p = document.createElement("p");
  p.textContent = "Stage 3 and 4 are coming in the next update. The words stay in box 0 for now.";
  content.appendChild(p);
  next.hidden = true;
}

// Click on "Next": moves to the next word (stage 1) or the next stage.
document.querySelector("#new-next").addEventListener("click", () => {
  if (!session) return;
  if (session.stage === 1) {
    if (session.index < session.words.length - 1) {
      session.index++;
    } else {
      session.stage = 2;
    }
  }
  renderStage();
});

// Click on "Stop": leave the session at any time.
document.querySelector("#new-stop").addEventListener("click", () => newDialog.close());

// Runs when the dialog closes (Stop button or Escape key): forget the session.
newDialog.addEventListener("close", () => {
  session = null;
  updateNewStatus();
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

//---------- start ----------
// Order matters: load the saved words first, convert old progress to the box 0 system,
// then build the box overview, fill it with the counters and finally start the first round.
loadWords();
migrateToBox0();   // must run after loadWords() and before the first view/game
buildView();
updateView();
newGame();