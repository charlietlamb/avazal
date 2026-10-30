const outcome = document.getElementById("outcome");
const render = (value) => {
  outcome.textContent = value
    ? JSON.stringify(value, null, 2)
    : "Not synced yet";
};
globalThis.chrome.storage.local
  .get("followedThreads")
  .then((value) => render(value.followedThreads));
document.getElementById("sync").addEventListener("click", () => {
  outcome.textContent = "Syncing…";
  globalThis.chrome.runtime.sendMessage("sync", render);
});
