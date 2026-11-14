const words = ["apple", "brain", "chair", "dream", "eagle"];
const secret = words[Math.floor(Math.random() * words.length)];

function raten() {
  const guess = document.querySelector("#guess").value.toLowerCase();

  if (guess.length !== 5) {
    document.querySelector("#msg").textContent = "5 Buchstaben bitte";
    return;
  }

  let html = "";

  for (let i = 0; i < guess.length; i++) {
    let klasse;
    if (guess[i] === secret[i]) {
      klasse = "correct";
    } else if (secret.includes(guess[i])) {
      klasse = "present";
    } else {
      klasse = "absent";
    }
    html += `<span class="${klasse}">${guess[i]}</span>`;
  }

  //run with click
  document.querySelector("#go").onclick = raten;
  //run with Enter
  document.querySelector("#guess").addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    raten();
  }
});
    
  document.querySelector("#board").innerHTML += "<p>" + html + "</p>";

  // richtiges wort
  if (guess === secret) {
    document.querySelector("#msg").textContent = "Gewonnen!";
  }
};