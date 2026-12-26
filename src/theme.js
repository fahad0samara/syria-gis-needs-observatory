/* Field Console theme: persisted choice, else OS preference. No flash:
   this classic script runs in <head> before first paint. */
(function () {
  var stored = null;
  try { stored = localStorage.getItem("fs-theme"); } catch (e) { /* private mode */ }
  var dark = stored ? stored === "dark"
    : window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.addEventListener("DOMContentLoaded", function () {
    var btn = document.querySelector(".theme-toggle");
    if (!btn) return;
    function sync() {
      var isDark = document.documentElement.dataset.theme === "dark";
      btn.setAttribute("aria-pressed", String(isDark));
      btn.setAttribute("aria-label", isDark ? "Switch to light theme" : "Switch to dark theme");
    }
    sync();
    btn.addEventListener("click", function () {
      var next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem("fs-theme", next); } catch (e) { /* ignore */ }
      sync();
    });
  });
})();
