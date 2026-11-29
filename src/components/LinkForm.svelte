<script>
  import { normalizeLink, parseYouTube } from "../lib/url.js";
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

  // A link pasted into the field opens at once, as with Paste.
  function pasted() {
    setTimeout(() => {
      if (parseYouTube(normalizeLink(app.input))) loadLink();
    });
  }

  function submit(event) {
    event.preventDefault();
    loadLink();
  }
</script>

<form onsubmit={submit} novalidate>
  <label for="link">YouTube link</label>
  <div class="row">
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
      placeholder="Video, playlist or channel"
        onpaste={pasted}
      aria-invalid={app.problem?.code === "bad-link" || app.problem?.code === "not-youtube"}
      onfocus={(e) => e.currentTarget.select()}
    />
      {#if canPaste}
        <button type="button" data-action="paste" onclick={paste} disabled={app.busy}>Paste</button>
      {/if}
    </div>
    <button
      type="submit"
      class:primary={!app.target}
      data-action="load" disabled={app.busy || !app.input.trim()}>
      {app.busy ? "Loading…" : "Load"}
    </button>
  </div>
  {#if pasteFailed}<p class="quiet">Long-press the box and choose Paste.</p>{/if}
</form>
