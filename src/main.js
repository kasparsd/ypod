import { mount } from "svelte";
import App from "./App.svelte";
import "./app.css";
import { framed } from "./lib/frame.js";

const target = document.getElementById("app");

if (framed()) {
  const message = document.createElement("p");
  message.setAttribute("role", "alert");
  message.textContent = "ypod can’t run inside another page. Open it in its own tab.";
  const link = document.createElement("a");
  link.href = location.href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = "Open ypod";
  target.append(message, link);
} else {
  mount(App, { target });
  registerWorker();
}

// The service worker keeps the app shell for opening offline (public/sw.js). Trusted Types guards the
// worker address like any script address, so it goes through one named policy that allows this origin only.
function registerWorker() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  const policy = window.trustedTypes?.createPolicy("ypod-worker", {
    createScriptURL(value) {
      const url = new URL(value, location.href);
      if (url.origin !== location.origin)
        throw new TypeError("The worker must come from this origin");
      return url.href;
    },
  });
  const address = "./sw.js";
  addEventListener("load", () => {
    navigator.serviceWorker
      .register(policy ? policy.createScriptURL(address) : address)
      .catch(() => {
        // no offline start; nothing else depends on it
      });
  });
}
