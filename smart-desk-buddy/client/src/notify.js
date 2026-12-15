// Any part of the app can call pushNotification(...) to add an item to the bell.
export function pushNotification(title, body = "", type = "info") {
  window.dispatchEvent(
    new CustomEvent("app-notify", { detail: { title, body, type } })
  );
}