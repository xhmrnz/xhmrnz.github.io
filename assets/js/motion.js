/* Headings appear line by line, once. Readers who ask for less motion get them
 * straight away.
 */
(() => {
  "use strict";
  if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.documentElement.classList.add("reveals");
  const seen = new IntersectionObserver(entries => entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add("is-seen");
    seen.unobserve(entry.target);
  }), {rootMargin: "0px 0px -12% 0px"});
  document.querySelectorAll(".lines").forEach(heading => seen.observe(heading));
})();
