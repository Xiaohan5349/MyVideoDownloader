// Theme choice ("system", "light" or "dark") for the popup and options page.
// A classic script in <head>: it runs before the first paint, so the page
// never flashes the other theme. That needs a synchronous read, hence
// localStorage (shared by the extension's pages) instead of chrome.storage.
(() => {
  const KEY = "theme";
  const systemLight = window.matchMedia("(prefers-color-scheme: light)");

  function savedTheme() {
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : "system";
  }

  function applyTheme() {
    const theme = savedTheme();
    document.documentElement.dataset.theme = theme === "system" ? (systemLight.matches ? "light" : "dark") : theme;
    const select = document.querySelector("#themeSelect");
    if (select) select.value = theme;
  }

  applyTheme();
  systemLight.addEventListener("change", applyTheme);
  // The other page changed it while this one is open.
  window.addEventListener("storage", applyTheme);
  document.addEventListener("DOMContentLoaded", () => {
    applyTheme();
    document.querySelector("#themeSelect")?.addEventListener("change", (event) => {
      localStorage.setItem(KEY, event.target.value);
      applyTheme();
    });
  });
})();
