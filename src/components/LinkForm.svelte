<script>
  import { app, loadLink } from "../state.svelte.js";

  let input = $state();
  let pasteFailed = $state(false);
  const canPaste = typeof navigator !== "undefined" && Boolean(navigator.clipboard?.readText);

  $effect(() => {
    if (app.focusPaste && input) input.focus();
  });

  async function paste() {
    try {
      app.input = (await navigator.clipboard.readText()).trim();
      pasteFailed = false;
      if (app.input) loadLink();
    } catch {
      pasteFailed = true;
      input?.focus();
    }
  }

  function submit(event) {
    event.preventDefault();
    loadLink();
  }
</script>

<form onsubmit={submit} novalidate>
  <label for="link">YouTube link</label>
  <div class="field">
    <input
      id="link"
      bind:this={input}
      bind:value={app.input}
      type="url"
      inputmode="url"
      enterkeyhint="go"
      autocomplete="off"
      autocapitalize="off"
      autocorrect="off"
      spellcheck="false"
      placeholder="Paste a video, playlist or channel link"
      aria-invalid={app.problem?.code === "bad-link" || app.problem?.code === "not-youtube"}
      onfocus={(e) => e.currentTarget.select()}
    />
    {#if canPaste}
      <button type="button" data-action="paste" onclick={paste} disabled={app.busy}>Paste</button>
    {/if}
  </div>
  {#if pasteFailed}<p class="hint">Long-press the box and choose Paste.</p>{/if}
  <button type="submit" class="primary wide" data-action="load" disabled={app.busy || !app.input.trim()}>
    {app.busy ? "Loading…" : "Load"}
  </button>
</form>
