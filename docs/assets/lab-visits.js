/* Load the shared Sahil Lab visit counter only on the hosted studio. Local copies make no request for it. */
if (/^(studio\.sahillab\.com|sahiljangra12\.github\.io)$/.test(location.hostname)) {
  const s = document.createElement("script");
  s.src = "https://sahillab.com/assets/lab/visits.js";
  s.defer = true;
  document.head.appendChild(s);
}
