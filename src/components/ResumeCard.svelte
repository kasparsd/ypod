<script>
  import { app, continueListening } from "../state.svelte.js";
</script>

{#if app.resume && !app.queue.length}
  <section class="card" aria-label="Continue listening">
    <p class="quiet">Pick up where you left off</p>
    <h2>{app.resume.title}</h2>
    <p class="quiet">{app.resume.left}</p>
    <button type="button" class="primary" data-action="continue" onclick={continueListening}>Continue</button>
  </section>
{/if}
