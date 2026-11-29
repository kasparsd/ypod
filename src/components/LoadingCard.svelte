<script>
  import { app } from "../state.svelte.js";
</script>

<!-- Holds the room of the card that is about to arrive, so what is below it doesn't jump. The pill says
     "Loading…" for assistive technology. -->
{#if app.busy && !app.target}
  <section class="card skeleton" aria-hidden="true" data-loading>
    <span class="bar short"></span>
    <span class="bar title"></span>
    <span class="bar mid"></span>
    <span class="bar action"></span>
    <span class="bar action"></span>
    <span class="bar action"></span>
  </section>
{/if}
