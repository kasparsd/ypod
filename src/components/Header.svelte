<script>
  import { app, currentSource } from "../state.svelte.js";

  let { onsources } = $props();
  const source = $derived(currentSource());
</script>

<header class="row">
  <h1>ypod</h1>
  {#if app.busy}<span class="pulse" aria-hidden="true"></span>{/if}
  <button
    type="button"
    class="bare source"
    data-action="open-sources"
    aria-label={`Source: ${source.label}. Change.`}
    onclick={onsources}
  >
    <span>{source.label}</span><span class="caret" aria-hidden="true"></span>
  </button>
</header>
