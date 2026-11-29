<script>
  import { app, cancel } from "../state.svelte.js";
</script>

<p role="status" aria-live="polite">
  {#if app.busy && app.slow}
    This is taking a while.
    <button type="button" class="bare" data-action="cancel" onclick={cancel}>Cancel</button>
  {:else}
    {app.status}
  {/if}
</p>
