const words = [
  {hint: "apfel", target: "apple"}, 
  {hint: "gehirn", target: "brain"},
  {hint: "traum", target: "dream"},
  {hint: "adler", target: "eagle"}
];
const pick = words[Math.floor(Math.random() * words.length)];
const secret = pick.target;

document.querySelector("#hint").textContent = "Übersetze: " + pick.hint;

function raten() {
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

  // richtiges wort
  if (guess === secret) {
    document.querySelector("#msg").textContent = "Gewonnen!";
  } else {}
  //delete input
    input.value = "";
    input.focus();
  }

  
    
//run with click
document.querySelector("#go").onclick = raten;
//run with Enter
document.querySelector("#guess").addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    raten();
  }
});