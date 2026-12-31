// The original strip opens at full resolution. Native dialog restores focus on close.
(() => {
  const dialog = document.querySelector(".photo-view");
  if (!dialog) return;
  const photos = [...document.querySelectorAll(".strip img")];
  const image = dialog.querySelector("img");
  const caption = dialog.querySelector("#photo-caption");
  let index = 0;
  function show(i) {
    index = (i + photos.length) % photos.length;
    const source = photos[index];
    image.src = source.src;
    image.alt = source.alt;
    caption.textContent = (index + 1) + " / " + photos.length + " · " + source.alt;
  }
  photos.forEach((img, i) => img.parentElement.addEventListener("click", () => {
    show(i);
    dialog.showModal();
  }));
  dialog.addEventListener("click", event => {
    const step = event.target.closest("[data-step]");
    if (step) show(index + Number(step.dataset.step));
    if (event.target === dialog || event.target.closest("[data-close]")) dialog.close();
  });
  dialog.addEventListener("keydown", event => {
    if (event.key === "ArrowLeft") show(index - 1);
    if (event.key === "ArrowRight") show(index + 1);
  });
})();
