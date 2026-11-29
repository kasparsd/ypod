<script>
  import { app, cancel } from "../state.svelte.js";
</script>

<div class="status" role="status" aria-live="polite">
  {#if app.busy && app.slow}
    <span>This is taking a while.</span>
    <button type="button" class="quiet" data-action="cancel" onclick={cancel}>Cancel</button>
  {:else}
    {app.status}
  {/if}
</div>
