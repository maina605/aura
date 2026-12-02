document.addEventListener("click", event => {
  const button = event.target.closest("[data-password-toggle]");
  if (!button) return;

  const input = document.getElementById(button.getAttribute("aria-controls"));
  if (!input) return;

  const isVisible = input.type === "password";
  input.type = isVisible ? "text" : "password";

  const label = isVisible ? "Hide password" : "Show password";
  button.setAttribute("aria-label", label);
  button.title = label;

  const icon = button.querySelector("i");
  if (icon) {
    icon.classList.toggle("fa-eye", !isVisible);
    icon.classList.toggle("fa-eye-slash", isVisible);
  }
});
