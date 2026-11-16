const words = [
  {hint: "apfel", target: "apple"}, 
  {hint: "gehirn", target: "brain"},
  {hint: "traum", target: "dream"},
  {hint: "adler", target: "eagle"}
];

const MAX_TRY = 4;
let count = 0;

let pick, secret;
let locked = false;

//preparation for a new game
function newGame(){
  pick = words[Math.floor(Math.random() * words.length)];
  secret = pick.target;
  locked = false;
  count = 0;

  document.querySelector("#hint").textContent = "Übersetze: " + pick.hint;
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