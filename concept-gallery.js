for (const panel of document.querySelectorAll('.concept-evidence-panel')) {
  const map = panel.querySelector('.concept-projection-image');
  const status = panel.querySelector('.concept-gallery-status');
  const buttons = [...panel.querySelectorAll('.concept-thumbnail')];
  const kind = panel.dataset.kind;
  for (const button of buttons) {
    const preload = new Image();
    preload.src = button.dataset.projection;
    button.addEventListener('click', () => {
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
      map.src = button.dataset.projection;
      map.alt = `${kind} token projections for image ranked ${button.dataset.rank}`;
      status.textContent = `Showing image ranked ${button.dataset.rank}.`;
    });
  }
}
