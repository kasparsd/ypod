<script>
  import { app, dismissTip } from "../state.svelte.js";
  import Icon from "./Icon.svelte";
</script>

{#if app.tip}
  <div class="tip">
    <span>
      <strong>Tip:</strong> for the most reliable playback with the screen locked, open the Share menu
      (under <strong>···</strong> on newer iOS), choose <strong>Add to Home Screen</strong>, and open ypod
      from there.
    </span>
    <button type="button" class="icon-btn" aria-label="Dismiss tip" onclick={dismissTip}><Icon name="close" /></button>
  </div>
{/if}
