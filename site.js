document.documentElement.classList.add("js");

const reveal = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { e.target.classList.add("in"); reveal.unobserve(e.target); }
}, { rootMargin: "0px 0px -10% 0px" });
document.querySelectorAll("[data-reveal]").forEach((el) => reveal.observe(el));

const demo = document.querySelector(".demo");
if (demo) {
  const script = demo.querySelector(".script");
  const marker = demo.querySelector(".marker");
  const pill = demo.querySelector(".pill");
  const caption = demo.querySelector(".caption");
  const time = demo.querySelector(".time");
  const words = script.textContent.trim().split(/\s+/);
  const spans = words.map((w) => Object.assign(document.createElement("span"), { textContent: w }));
  script.replaceChildren(marker, ...spans.flatMap((s) => [s, " "]));

  // The story: speak, pause, speak, go off script, come back, finish.
  const story = [
    { until: 13, state: "speaking", text: "<b>You speak.</b> The next word is always marked." },
    { pause: 2400, state: "waiting", text: "<b>You pause.</b> The script waits for you." },
    { until: 20, state: "speaking", text: "<b>You keep going.</b> Said words fade away." },
    { pause: 2800, state: "lost", text: "<b>You go off script.</b> It holds your place." },
    { until: words.length, state: "speaking", text: "<b>You're back.</b> It finds you again." },
    { pause: 2600, state: "done", text: "Free. No account. Nothing leaves your iPhone." },
  ];
  const labels = { speaking: "Following", waiting: "Following", lost: "Finding your place", done: "Following" };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let cursor = 0;
  let seconds = 0;

  const paint = () => {
    spans.forEach((s, i) => { s.className = i < cursor - 2 ? "said" : i < cursor ? "heard" : ""; });
    const target = spans[Math.min(cursor, spans.length - 1)];
    const pad = 0.12 * target.offsetHeight;
    marker.style.width = `${target.offsetWidth + 2 * pad}px`;
    marker.style.height = `${target.offsetHeight}px`;
    marker.style.transform = `translate(${target.offsetLeft - pad}px, ${target.offsetTop}px)`;
    marker.style.opacity = cursor >= spans.length ? 0 : 1;
  };
  const setState = (step) => {
    demo.dataset.state = step.state;
    pill.textContent = labels[step.state];
    caption.innerHTML = step.text;
  };

  setInterval(() => { seconds++; time.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`; }, 1000);
  addEventListener("resize", paint);

  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (still) {
    cursor = 13;
    setState(story[0]);
    paint();
  } else {
    (async () => {
      for (;;) {
        cursor = 0;
        seconds = 0;
        paint();
        for (const step of story) {
          setState(step);
          if (step.pause) { await sleep(step.pause); continue; }
          while (cursor < step.until) {
            cursor++;
            paint();
            await sleep(/[.,:]$/.test(words[cursor - 1]) ? 520 : 260 + Math.random() * 140);
          }
        }
      }
    })();
  }
}
