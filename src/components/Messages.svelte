<script>
  import { app, cancel } from "../state.svelte.js";
</script>

<!-- A notice over the bottom of the screen (above the player when there is one): one look for all of them, and
     it takes no room in the page, so nothing moves when it comes or goes. It is always in the page, empty and
     out of view when there is nothing to say, so a screen reader announces what is put into it. -->
<p class="pill" role="status" aria-live="polite" data-status>
  {#if app.busy && app.slow}
    <span>This is taking a while.</span>
    <button type="button" class="bare" data-action="cancel" onclick={cancel}>Cancel</button>
  {:else}
    {app.status}
  {/if}
</p>
