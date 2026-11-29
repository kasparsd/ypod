<script>
  import { app, currentSource } from "../state.svelte.js";

  let { onsources } = $props();
  const source = $derived(currentSource());
</script>

<header>
  <h1>ypod</h1>
  <div class="head-right">
    {#if app.busy}<span class="pulse" aria-hidden="true"></span>{/if}
    <button type="button" class="pill" data-action="open-sources" aria-label={`Source: ${source.label}. Change.`} onclick={onsources}>
      {source.label}
    </button>
  </div>
</header>
