<script>
  import { app, continueListening } from "../state.svelte.js";
</script>

{#if app.resume && !app.queue.length}
  <section class="card" aria-label="Continue listening">
    <div class="s">Pick up where you left off</div>
    <div class="t">{app.resume.title}</div>
    <div class="s">{app.resume.left}</div>
    <button type="button" class="primary" data-action="continue" onclick={continueListening}>Continue</button>
  </section>
{/if}
