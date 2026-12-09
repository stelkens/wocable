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

//return the box of the word. Words without box value return box 1
function boxFrom(word){
  const target = progress[word.toLowerCase()];
  return target ? target.box : 1;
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
  newBox = Math.max(1, Math.min(NUM_BOXES, newBox));
  progress[key] = { box: newBox };
  saveProgress();
  return { oldBox, newBox };
}

//weighting of the 8 boxes
const WEIGHTING = [20, 14, 10, 7, 5, 3, 2, 1];

function pickWord() {
  //puts all words in array but last word to prevent picking same word again
  let candidat = words.filter((w) => w.target !== lastWord);
  if (candidat.length === 0) candidat = words;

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
  const counts = Array(NUM_BOXES).fill(0);
  for (const w of words){
    counts[boxFrom(w.target) - 1]++;
  }
  for (let i = 0; i < NUM_BOXES; i++){
    document.querySelector(`#box-${i + 1} b`).textContent = counts[i];
  }
}

//build box overview
function buildView(){
  const elem = document.querySelector("#boxView");
  elem.innerHTML = "";
  for (let i = 1; i <= NUM_BOXES; i++){
    elem.innerHTML += `<div class="boxes" id="box-${i}">Box ${i}: <b>0</b></div>`;
  }
}

//preparation for a new game
function newGame(){
  pick = pickWord();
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

//one pair per line: hint ; solution  (separator: semicolon or tab)
function parseVocab(text) {
  const result = [];
  for (const line of text.split("\n")) {
    const m = line.match(/^(.*?)(?:\t|;)(.*)$/);
    if (m && m[1].trim() && m[2].trim()) {
      result.push({ hint: m[1].trim(), target: m[2].trim() });
    }
  }
  return result;
}

//save the whole word list
function saveWords() {
  localStorage.setItem(WORDS_KEY, JSON.stringify(words));
}

//load saved word list. Without a saved list the default list stays
function loadWords() {
  try {
    const text = localStorage.getItem(WORDS_KEY);
    if (text) {
      const list = JSON.parse(text);
      if (Array.isArray(list) && list.length) words = list;
      return;
    }
    // one-time migration of the old raw text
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

//listeners for the vocabulary dialog
document.querySelector("#open-vocab").addEventListener("click", (e) => {
  e.preventDefault();
  document.querySelector("#vocab-text").value = "";
  document.querySelector("#vocab-msg").textContent = "";
  document.querySelector("#vocab-dialog").showModal();
});
document.querySelector("#vocab-cancel").addEventListener("click", () => {
  document.querySelector("#vocab-dialog").close();
});

//add new words, skip words that already exist
document.querySelector("#vocab-save").addEventListener("click", () => {
  const parsed = parseVocab(document.querySelector("#vocab-text").value);
  const msg = document.querySelector("#vocab-msg");
  if (!parsed.length) {
    msg.textContent = "No valid lines found.";
    return;
  }


  const known = new Set(words.map((w) => w.target.toLowerCase()));
  const fresh = [];
  let skipped = 0;
  for (const w of parsed) {
    const key = w.target.toLowerCase();
    if (known.has(key)) {
      skipped++;
      continue;
    }
    known.add(key);
    fresh.push(w);
  }

  if (fresh.length > 0) {
    words.push(...fresh);
    saveWords();
  }
  document.querySelector("#vocab-text").value = "";
  msg.textContent = fresh.length + " added, " + skipped + " already in the list.";
  updateView();
});

//---------- start ----------
loadWords();
buildView();
updateView();
newGame();