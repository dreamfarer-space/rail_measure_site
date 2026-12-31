(() => {
  const menu = document.querySelector(".sitebar details");
  if (menu) {
    document.addEventListener("click", e => {
      if (!menu.contains(e.target) || e.target.closest("a")) menu.open = false;
    });
    document.addEventListener("keydown", e => {
      if (e.key === "Escape" && menu.open) {
        menu.open = false;
        menu.querySelector("summary").focus();
      }
    });
  }
  const dark = matchMedia("(prefers-color-scheme: dark)");
  const sync = () => document.querySelectorAll(".iso[data-theme]").forEach(el => {
    el.dataset.theme = document.documentElement.dataset.theme || (dark.matches ? "dark" : "light");
  });
  sync();
  dark.addEventListener("change",sync);
  new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});

  const carts = [...document.querySelectorAll("[data-cart]")];
  for (const button of carts) {
    button.addEventListener("click", () => {
      for (const item of carts) item.setAttribute("aria-pressed", String(item === button));
      document.querySelector(".viewer").classList.toggle("cart-b", button.dataset.cart === "1");
      document.querySelector(".selector>span").textContent = button.dataset.role;
    });
  }
  for (const stage of document.querySelectorAll(".iso-stage,.sp-stage")) {
    stage.addEventListener("pointerdown", ev => {
      if (ev.pointerType === "mouse") return;
      stage.dispatchEvent(new PointerEvent("pointermove", {clientX:ev.clientX,clientY:ev.clientY,pointerType:ev.pointerType,bubbles:true}));
    });
  }
  const sections = [...document.querySelectorAll(".toc a")].map(a => [a,document.getElementById(a.hash.slice(1))]);
  let active;
  function track() {
    const end = scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
    const current = end ? sections.at(-1) : sections.findLast(([,h]) => h.getBoundingClientRect().top <= 125);
    if (active === current) return;
    active?.[0].removeAttribute("aria-current");
    active = current;
    active?.[0].setAttribute("aria-current","location");
  }
  addEventListener("scroll",track,{passive:true});
  addEventListener("resize",track);
  track();

  const photos = [...document.querySelectorAll(".parts button")];
  if (!photos.length) return;
  const dialog = document.querySelector(".photo-view");
  function show(photo) {
    const source = photo.querySelector("img");
    dialog.querySelector("img").src = source.src;
    dialog.querySelector("p").textContent = photo.innerText;
    dialog.showModal();
  }
  photos.forEach(p => p.onclick = () => show(p));
  dialog.querySelector("button").onclick = () => dialog.close();
  dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
})();
