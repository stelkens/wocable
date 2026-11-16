const words = [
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

const MAX_TRY = 4;
const NUM_BOXES = 8;
const SAVE_KEY = "wocable-progress";
let count = 0;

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
    return{};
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

//Calculates new box of word according to amout of guesses
function changeBox(word, numGuesses, win){
  currendBox = boxFrom(word);
  newBox = currendBox;
  if (!win){
    newBox -= 2;
  } else {
    if (numGuesses === 1){
      newBox += 2;
    } else if ( numGuesses <= 3){
      newBox++;
    }
  }
  newBox = Math.max(1,Math.min(NUM_BOXES,newBox));
  progress[word] ={ box: newBox};
  saveProgress();
}

//weighting of the 8 boxes
const WEIGHTING = [20,14,10,7,5,3,2,1]
let lastWord = null;

function pickWord() {
  //don't pick the same word 2 times if there are other words
  let candidat = words.filter((w) => w.target !== lastWord);
  if (candidat.length === 0) candidat = words;

  //sort words according to their boxes
  const boxes = Array.from({ length: NUM_BOXES }, () => []);
  for (const w of candidat) {
    boxes[boxFrom(w.target) - 1]. push(w);
  }

  //count sum of weight from all boxes with words
  let sum =0;
  for (let i = 0; i < NUM_BOXES; i++){
    if (boxes[i].length > 0) sum += WEIGHTING[i];
  }

  //pick box according to weight
  let r = Math.random() * sum;
  for(let i = 0; i < NUM_BOXES; i++) {
    if(boxes[i].length === 0) continue;
    r -= WEIGHTING[i];
    if (r < 0) {
      const list = boxes[i];
      return list[Math.floor(Math.random() * list.length)];
    }
  }
}

//preparation for a new game
function newGame(){
  pick = pickWord();
  lastWord = pick.target;
  secret = pick.target;
  locked = false;
  count = 0;

  document.querySelector("#hint").textContent = "Übersetze: " + pick.hint;
  document.querySelector("#box").textContent = "Box " + boxFrom(secret) + " from " + NUM_BOXES;
  document.querySelector("#board").innerHTML = "";
  document.querySelector("#msg").textContent = "";
  document.querySelector("#guess").value = "";
  document.querySelector("#guess").focus();
}

function endOfGame(titel) {
    locked = true;
    document.querySelector("#correct-title").textContent = titel;
    document.querySelector("#correct-text").textContent = pick.hint + " -> " + secret;
    document.querySelector("#correct").showModal();
}


function guessing() {
  if(locked) return;
  const input = document.querySelector("#guess");
  const guess = input.value.toLowerCase().trim();

  if (guess.length === 0) {
    document.querySelector("#msg").textContent = "Geb ein Wort ein";
    return;
  }

  const n = guess.length;
  const result = Array(n).fill("absent");
  const left = secret.split("");

  // Checks for correct letters
  for (let i= 0; i < n; i++){
    if (guess[i] === secret[i]) {
      result[i] = "correct";
      left[i] = null;
    }
  }

  // Checks for letters in word but wrong position
  for (let i= 0; i < n; i++){
    if (guess[i] === secret[i]) continue;

    const j = left.indexOf(guess[i])
    if (j !== -1) {
      result[i] = "present";
      left[j] = null;
     }
  }

  //builds html
  let html = ""
  for(let i = 0; i < n; i++) {
    html += `<span class="${result[i]}">${guess[i]}</span>`;
  }
  
  document.querySelector("#board").innerHTML += "<p>" + html + "</p>";

  count++;

  // right word. show window with both words and button for start next game
  if (guess === secret) {
    endOfGame("That was correct!")
    } else if (count >= MAX_TRY) {
    endOfGame("For next time, it's:")
    } else {
      //delete input
      input.value = "";
      input.focus();
    }
    changeBox(guess, count, guess === secret);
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
document.querySelector("#correct").addEventListener("close", newGame)

newGame ();