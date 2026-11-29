<script>
  import { app, dismissTip } from "../state.svelte.js";
</script>

{#if app.tip}
  <section aria-label="Tip">
    <p class="quiet">
      For the most reliable playback with the screen locked, open the Share menu (under <strong>···</strong> on
      newer iOS), choose <strong>Add to Home Screen</strong>, and open ypod from there.
    </p>
    <button type="button" data-action="dismiss-tip" onclick={dismissTip}>Got it</button>
  </section>
{/if}
